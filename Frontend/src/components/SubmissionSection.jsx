import { Fragment, memo, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { translateUiLabel } from "../i18n.js";
import { normalizeTrackedBoardCategoryName } from "./StudioWorkspaceSection.jsx";
import WorkspaceAide, { AideButton } from "./WorkspaceAide.jsx";
import MaterialLibraryModal from "./MaterialLibraryModal.jsx";
import { upsertMaterial } from "./materialLibrary.js";
import { getBomItemPriceRange } from "../bom/bomPricing.js";
import { BOM_CATEGORIES } from "../bom/bomKits.js";
import { computeBomFromPlan } from "../bom/estimateFromPlan.js";
import { generateInstallationGuideHtml } from "../bom/bomInstallationGuide.js";

// ─── Quebec tax rates ───────────────────────────────────────────────
const TPS_RATE = 0.05;
const TVQ_RATE = 0.09975;

// ─── Quote number helper ────────────────────────────────────────────
function generateQuoteNumber() {
    const now = new Date();
    const yy = String(now.getFullYear()).slice(2);
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const rnd = String(Math.floor(Math.random() * 900) + 100);
    return `SOU-${yy}${mm}${dd}-${rnd}`;
}

function getTodayString() {
    return new Date().toISOString().slice(0, 10);
}

function getValidUntilString() {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
}

function formatCAD(value) {
    return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 2 }).format(Number(value) || 0);
}

// ─── Client directory (persisted in localStorage) ──────────────────────
const CLIENT_DIRECTORY_STORAGE_KEY = "desiagn-client-directory";

function loadClientDirectory() {
    const seen = new Map();
    // Local submission directory (legacy)
    try {
        const raw = localStorage.getItem(CLIENT_DIRECTORY_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                parsed.forEach((entry) => {
                    const name = String(entry?.name || "").trim();
                    if (!name) return;
                    const key = name.toLowerCase();
                    if (seen.has(key)) return;
                    seen.set(key, {
                        id: String(entry?.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
                        name,
                        address: String(entry?.address || "").trim(),
                        phone: String(entry?.phone || "").trim(),
                        email: String(entry?.email || "").trim(),
                        savedAt: String(entry?.savedAt || "")
                    });
                });
            }
        }
    } catch (_e) { /* ignore */ }
    // CRM clients (reno-clients) — merged so they appear here too
    try {
        const raw2 = localStorage.getItem("reno-clients");
        if (raw2) {
            const parsed2 = JSON.parse(raw2);
            if (Array.isArray(parsed2)) {
                parsed2.forEach((entry) => {
                    const name = String(entry?.name || "").trim();
                    if (!name) return;
                    const key = name.toLowerCase();
                    const fullAddress = [entry?.address, entry?.city, entry?.postalCode].filter(Boolean).join(", ");
                    if (seen.has(key)) {
                        // Enrich existing if fields empty
                        const ex = seen.get(key);
                        if (!ex.address && fullAddress) ex.address = fullAddress;
                        if (!ex.phone && entry?.phone) ex.phone = String(entry.phone).trim();
                        if (!ex.email && entry?.email) ex.email = String(entry.email).trim();
                        return;
                    }
                    seen.set(key, {
                        id: String(entry?.id || `crm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
                        name,
                        address: fullAddress,
                        phone: String(entry?.phone || "").trim(),
                        email: String(entry?.email || "").trim(),
                        savedAt: String(entry?.updatedAt || entry?.createdAt || "")
                    });
                });
            }
        }
    } catch (_e) { /* ignore */ }
    return Array.from(seen.values());
}

function persistClientDirectory(list) {
    try {
        localStorage.setItem(CLIENT_DIRECTORY_STORAGE_KEY, JSON.stringify(list));
    } catch (_e) { /* quota */ }
}

function upsertClientInDirectory(list, client) {
    const cleaned = {
        id: client.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: String(client.name || "").trim(),
        address: String(client.address || "").trim(),
        phone: String(client.phone || "").trim(),
        email: String(client.email || "").trim(),
        savedAt: new Date().toISOString()
    };
    if (!cleaned.name) return list;
    const matchKey = cleaned.name.toLowerCase();
    const next = list.filter((entry) => entry.id !== cleaned.id && entry.name.toLowerCase() !== matchKey);
    next.unshift(cleaned);
    return next.slice(0, 200);
}

// ─── Header style definitions (14 styles) ──────────────────────────────
const HEADER_STYLES = [
    { id: "diagonal",  labelFr: "Argent",      labelEn: "Silver"    }, // diagonal silver stripes
    { id: "prism",     labelFr: "Prisme",      labelEn: "Prism"     }, // diagonal color polygon cut
    { id: "topband",   labelFr: "Bandeau",     labelEn: "Top Band"  }, // thick top color bar
    { id: "split",     labelFr: "Panneau",     labelEn: "Split"     }, // left color / right white
    { id: "corporate", labelFr: "Corporatif",  labelEn: "Corporate" }, // dark bg + accent stripe
    { id: "chevron",   labelFr: "Chevron",     labelEn: "Chevron"   }, // bold arrow shapes
    { id: "luxe",      labelFr: "Luxe",        labelEn: "Luxe"      }, // premium dark + thin line
    { id: "geo",       labelFr: "Géo",         labelEn: "Geo"       }, // geometric triangles
    { id: "fade",      labelFr: "Dégradé",     labelEn: "Fade"      }, // color-to-white gradient
    { id: "scan",      labelFr: "Trait fin",   labelEn: "Fine Line" }, // precision line pattern
    { id: "wave",      labelFr: "Vague",       labelEn: "Wave"      }, // SVG wave cutout
    { id: "solid",     labelFr: "Aplat",       labelEn: "Solid"     }, // full color fill
    { id: "bar",       labelFr: "Bande",       labelEn: "Bar"       }, // compact color bar
];

// ─── Complete palette presets ────────────────────────────────────────────
const COLOR_PRESETS = [
    { name: "Or classique",  style: "diagonal",  primary: "#c8960c", accent: "#1f2937", text: "#374151" },
    { name: "Marine",        style: "topband",   primary: "#1e40af", accent: "#1e3a5f", text: "#1e293b" },
    { name: "Vert forêt",    style: "prism",     primary: "#16a34a", accent: "#14532d", text: "#374151" },
    { name: "Bordeaux",      style: "split",     primary: "#9f1239", accent: "#881337", text: "#292524" },
    { name: "Violet royal",  style: "chevron",   primary: "#7c3aed", accent: "#2d1b69", text: "#1e1b4b" },
    { name: "Ardoise",       style: "scan",      primary: "#64748b", accent: "#1e293b", text: "#334155" },
    { name: "Teal",          style: "fade",      primary: "#0d9488", accent: "#134e4a", text: "#115e59" },
    { name: "Noir élite",    style: "luxe",      primary: "#c8960c", accent: "#0f172a", text: "#334155" },
    { name: "Framboise",     style: "geo",       primary: "#db2777", accent: "#831843", text: "#500724" },
    { name: "Acier",         style: "corporate", primary: "#3b82f6", accent: "#1e3a5f", text: "#1e293b" },
    { name: "Émeraude",      style: "wave",      primary: "#059669", accent: "#064e3b", text: "#065f46" },
];

function hexToRgba(hex, alpha) {
    try {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r},${g},${b},${alpha})`;
    } catch { return hex; }
}

function lightenHex(hex, amount = 40) {
    if (!hex || hex.length !== 7 || hex[0] !== "#") return hex;
    try {
        const r = Math.min(255, parseInt(hex.slice(1, 3), 16) + amount);
        const g = Math.min(255, parseInt(hex.slice(3, 5), 16) + amount);
        const b = Math.min(255, parseInt(hex.slice(5, 7), 16) + amount);
        return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
    } catch { return hex; }
}

// Returns true if perceived luminance < 128 (i.e. dark background → need light text)
function isDarkColor(hex) {
    if (!hex || hex.length !== 7 || hex[0] !== "#") return false;
    try {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return (0.299 * r + 0.587 * g + 0.114 * b) < 128;
    } catch { return false; }
}

function parseMid(item) {
    const low = Number(item?.low) || 0;
    const high = Number(item?.high) || 0;
    if (low === 0 && high === 0) return 0;
    return Math.round((low + high) / 2);
}

/* ─── Material category inference ───────────────────────────────────
 * Map a free-text label to a canonical Quebec reno trade category so
 * the soumission can group lines by corps de métier — utilisé aussi
 * bien pour matériaux que pour main-d'œuvre. Returns "" if no match. */
const MATERIAL_CATEGORY_RULES = [
    { cat: "Démolition et protection", re: /démolition|déconstruction|protection|disposition|conteneur|bâche|écocentre|tri.*matières|sacs? à débris|gravats/i },
    { cat: "Charpente et structure", re: /charpente|colombage|montant|poutre|solive|contreplaqué|\bosb\b|sous-plancher|linteau|header|jack stud|king stud|cripple|sablière|lisse/i },
    { cat: "Isolation", re: /isolation|isolant|laine\b|polyuréthane|polystyrène|\bxps\b|iso-clad|pare-vapeur|pare-air|polythène|membrane d'étanchéité/i },
    { cat: "Plomberie", re: /plomberie|robinet|robinetterie|évier|lavabo|toilette|cuvette|réservoir|drain|valve|conduit d'eau|raccord plomb|baignoire|bain\b|douche|colonne|pommeau|mitigeur|cartouche|broyeur|p-trap|chauffe-eau/i },
    { cat: "Chauffage et ventilation", re: /chauffage|fournaise|radiateur|plinthe chauffante|thermopompe|climatisation|ventilation|hotte|échangeur|\bhrv\b|\bvrc\b|\bvrv\b|conduit d'air|grille|évent|capot mural|conduit flex|ventilateur sdb/i },
    { cat: "Électricité", re: /électricité|électrique|prise|interrupteur|panneau électr|disjoncteur|\bfil\b|câble|gradateur|thermostat|détecteur|marrette|wire nut|boîte électrique|boîte octogonale|plaque 1g|nmd-90/i },
    { cat: "Éclairage", re: /éclairage|luminaire|lumière|plafonnier|encastré|suspension|applique|spot\b|lampe|ampoule|\bdel\b|\bled\b/i },
    { cat: "Murs et finition (gypse, peinture)", re: /gypse|placoplâtre|peinture|apprêt|joint|composé|plâtre|ruban à joints|coin métallique|vis à gypse|strapping|fourrure|frogtape/i },
    { cat: "Plinthes et moulures", re: /plinthe(?! chauffante)|moulure|cadrage|quart-de-rond|seuil de transition|clou.*finition|calfeutrant peinturable/i },
    { cat: "Céramique et carrelage", re: /céramique|carrelage|tuile|mosaïque|coulis|cementboard|redgard|schluter|kerdi|ditra|membrane découplage|mortier polymère/i },
    { cat: "Plancher", re: /plancher|sol stratifié|vinyle|\blvp\b|bois franc|ingén|tapis|sous-couche|sous-plancher/i },
    { cat: "Portes et fenêtres", re: /\bporte\b|\bfenêtre\b|cadre de porte|seuil|jambage|moustiquaire|charnière|poignée passage|butoir|porte 60 min/i },
    { cat: "Armoires et comptoirs", re: /armoire|comptoir|dosseret|îlot|caisson|tiroir|poignée(?! passage)|quincaillerie d'armoire/i },
    { cat: "Salle de bain — accessoires", re: /accessoire de salle de bain|miroir|porte-serviette|barre d'appui|tablette|crochet/i },
    { cat: "Quincaillerie et fixations", re: /vis structurelle|clous? charpente|simpson|grk|connecteur|tapcon|cementboard.*vis|vis béton|calfeutrant acoustique/i },
    { cat: "Divers chantier", re: /papier de protection|ruban à masquer|mèche|sacs? à débris contractor|filtre.*aspirateur|masque n95|gants? cuir|lames? scie|lame.*couteau|disque coupe|sheathing tape|ruban tuck|kit.*brosse|rouleaux/i }
];

function inferMaterialCategory(label) {
    const text = String(label || "").trim();
    if (!text) return "";
    for (const rule of MATERIAL_CATEGORY_RULES) {
        if (rule.re.test(text)) return rule.cat;
    }
    return "";
}

// ─── Build initial line items from estimate data ─────────────────────

/* Helper : matériaux issus du BOM (Métré). Une ligne par article BOM
 * avec qty/unit/category réels — c'est la source de vérité du plan. */
function buildMaterialLinesFromBom(bomMaterials, pricingByLabel = null) {
    if (!Array.isArray(bomMaterials) || bomMaterials.length === 0) return [];
    const midOf = (low, high) => {
        const l = Number(low) || 0;
        const h = Number(high) || 0;
        if (l === 0 && h === 0) return 0;
        return Math.round((l + h) / 2);
    };
    const lines = [];
    let idx = 0;
    bomMaterials.forEach((mat) => {
        const name = String(mat?.name || "").trim();
        if (!name) return;
        const rawQty = Number(mat?.orderedQuantity || mat?.quantity || 0);
        if (!(rawQty > 0)) return;
        const qty = Math.round(rawQty * 100) / 100;
        const unit = String(mat?.unit || "u").trim() || "u";
        const category = String(mat?.category || "").trim();
        const range = getBomItemPriceRange(name, unit) || { low: 0, high: 0 };
        const pricing = pricingByLabel && pricingByLabel.get(name.toLowerCase());
        const exact = Number(pricing?.exactAmount) || 0;
        const unitPrice = exact > 0
            ? (qty > 0 ? Math.round((exact / qty) * 100) / 100 : exact)
            : midOf(range.low, range.high);
        const sources = Array.isArray(mat?.sources) ? mat.sources : [];
        const sourceNote = sources.length
            ? sources.map((s) => `P${s.room}: ${typeof s.qty === "number" ? s.qty.toFixed(1) : s.qty}`).join(", ")
            : "";
        const noteBits = [
            `${range.low.toFixed(2)}-${range.high.toFixed(2)} $/${unit}`,
            sourceNote && `Pièces : ${sourceNote}`
        ].filter(Boolean);
        lines.push({
            id: `mat-${idx++}`,
            description: name,
            qty,
            unit,
            unitPrice,
            note: noteBits.join(" • "),
            category
        });
    });
    return lines;
}

function buildInitialLines(activeEstimate, contractorPricingRows, trackedMaterialProducts = [], hiddenCategoryKeys = [], activeMaterialBoard = []) {
    /* Mid-point fallback : si le contractor pricing n'a pas d'exactAmount
     * (l'utilisateur n'a pas tapé de prix), on utilise le mid de la
     * fourchette estimée pour que la ligne apparaisse quand même. Le
     * user pourra l'éditer dans la soumission. */
    const midOf = (low, high) => {
        const l = Number(low) || 0;
        const h = Number(high) || 0;
        if (l === 0 && h === 0) return 0;
        return Math.round((l + h) / 2);
    };

    /* BOM matériaux du plan : source de vérité quand disponible.
     * Override les listes agrégées de contractorPricingRows /
     * materialItems pour la section "Matériaux" — chaque article est
     * affiché avec sa quantité réelle, son unité réelle, sa catégorie BOM. */
    const bomMaterials = Array.isArray(activeEstimate?.bomResult?.materials)
        ? activeEstimate.bomResult.materials
        : [];
    const pricingByLabel = new Map();
    (Array.isArray(contractorPricingRows) ? contractorPricingRows : []).forEach((row) => {
        const key = String(row?.label || "").trim().toLowerCase();
        if (key) pricingByLabel.set(key, row);
    });
    const bomMaterialLines = bomMaterials.length > 0
        ? buildMaterialLinesFromBom(bomMaterials, pricingByLabel)
        : null;

    // Prefer contractor pricing rows (manually entered prices from Pré-soumission estimée)
    if (contractorPricingRows && contractorPricingRows.length > 0) {
        const toLine = (prefix) => (r, i) => {
            const exact = Number(r.exactAmount) || 0;
            const fallback = midOf(r.low, r.high);
            return {
                id: `${prefix}-${i}`,
                description: r.labelOverride || r.label || "—",
                qty: 1,
                unit: "forfait",
                unitPrice: exact > 0 ? exact : fallback,
                note: r.noteOverride || r.note || ""
            };
        };
        const labor = contractorPricingRows
            .filter((r) => r.categoryType === "labor")
            .map(toLine("labor"));

        // Si les rows portent directement les champs BOM structurés
        // (bomQty/bomUnit), on les utilise tels quels — c'est la source la
        // plus fidèle. Sinon on retombe sur bomMaterialLines (calculé depuis
        // activeEstimate.bomResult.materials) puis sur les rows agrégées.
        const materialRowsWithBom = contractorPricingRows
            .filter((r) => r.categoryType === "materials" && r.bomQty && r.bomUnit);
        let material;
        if (materialRowsWithBom.length > 0) {
            material = materialRowsWithBom.map((r, i) => {
                const exact = Number(r.exactAmount) || 0;
                const qty = Number(r.bomQty) || 0;
                const unitFromExact = exact > 0 && qty > 0 ? exact / qty : 0;
                const unitMid = (Number(r.bomUnitPriceLow || 0) + Number(r.bomUnitPriceHigh || 0)) / 2;
                const unitPrice = unitFromExact > 0 ? unitFromExact : unitMid;
                const priceRangeNote = (r.bomUnitPriceLow > 0 || r.bomUnitPriceHigh > 0)
                    ? `${Number(r.bomUnitPriceLow).toFixed(2)}-${Number(r.bomUnitPriceHigh).toFixed(2)} $/${r.bomUnit}`
                    : "";
                const sourcesNote = Array.isArray(r.bomSources) && r.bomSources.length
                    ? "Pièces : " + r.bomSources.map((s) => `P${s.room}:${typeof s.qty === "number" ? s.qty.toFixed(1) : s.qty}`).join(", ")
                    : "";
                return {
                    id: `mat-${i}`,
                    description: r.labelOverride || r.bomName || r.label || "—",
                    qty: Math.round(qty * 100) / 100,
                    unit: r.bomUnit,
                    unitPrice: Math.round(unitPrice * 100) / 100,
                    note: [priceRangeNote, sourcesNote].filter(Boolean).join(" • "),
                    category: r.bomCategory || ""
                };
            });
        } else if (bomMaterialLines !== null) {
            material = bomMaterialLines;
        } else {
            material = contractorPricingRows
                .filter((r) => r.categoryType === "materials")
                .map(toLine("mat"));
        }

        const misc = contractorPricingRows
            .filter((r) => r.categoryType === "business")
            .map(toLine("biz"));

        return {
            labor,
            material: mergeTrackedMaterialLines(material, trackedMaterialProducts, hiddenCategoryKeys, activeMaterialBoard),
            misc
        };
    }

    // Fallback: use AI estimate ranges (mid-point)
    if (!activeEstimate) {
        return {
            labor: [],
            material: mergeTrackedMaterialLines([], trackedMaterialProducts, hiddenCategoryKeys, activeMaterialBoard),
            misc: []
        };
    }

    const laborLines = (activeEstimate.laborItems || []).map((item, i) => ({
        id: `labor-${i}`,
        description: item.label || "—",
        qty: 1,
        unit: "forfait",
        unitPrice: parseMid(item),
        note: item.note || ""
    }));

    const materialLines = bomMaterialLines !== null
        ? bomMaterialLines
        : (activeEstimate.materialItems || []).map((item, i) => ({
            id: `mat-${i}`,
            description: item.label || "—",
            qty: 1,
            unit: "forfait",
            unitPrice: parseMid(item),
            note: item.note || ""
        }));

    const businessLines = (activeEstimate.businessItems || []).map((item, i) => ({
        id: `biz-${i}`,
        description: item.label || "Ajustement",
        qty: 1,
        unit: "forfait",
        unitPrice: parseMid(item),
        note: item.note || ""
    }));

    return {
        labor: laborLines,
        material: mergeTrackedMaterialLines(materialLines, trackedMaterialProducts, hiddenCategoryKeys, activeMaterialBoard),
        misc: businessLines
    };
}

/* Append tracked material products (planche items) that aren't already
   covered by a material line. Categories are matched canonically — if a
   line description already mentions the category (e.g. "Armoires") we keep
   the existing line; otherwise we append a new line with the tracked
   product price so it shows up in the soumission totals. */
function mergeTrackedMaterialLines(materialLines, trackedMaterialProducts, hiddenCategoryKeys, activeMaterialBoard) {
    const tracked = Array.isArray(trackedMaterialProducts) ? trackedMaterialProducts : [];
    if (tracked.length === 0) return materialLines;

    const hiddenSet = new Set(
        (Array.isArray(hiddenCategoryKeys) ? hiddenCategoryKeys : [])
            .map((key) => String(key || "").toLowerCase().trim())
            .filter(Boolean)
    );

    /* Track which canonical keys are already represented in the existing
       material lines so we don't duplicate. We approximate by checking
       whether a line's description starts with or equals the category
       name (case-insensitive, accent-insensitive). */
    const norm = (value) => String(value || "")
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLowerCase().trim();

    const linesByKey = new Map();
    materialLines.forEach((line) => {
        const desc = norm(line?.description);
        if (!desc) return;
        linesByKey.set(desc, line);
    });

    const isCategoryAlreadyCovered = (categoryName) => {
        const target = norm(categoryName);
        if (!target) return false;
        for (const desc of linesByKey.keys()) {
            if (desc === target) return true;
            if (desc.startsWith(target + " ")) return true;
            if (desc.includes(target)) return true;
        }
        return false;
    };

    /* Walk the planche order: board cards first, then any tracked extras. */
    const orderedKeys = [];
    const seenKeys = new Set();
    const trackedByKey = new Map();
    tracked.forEach((entry) => {
        const key = norm(entry?.categoryName);
        if (!key) return;
        if (!trackedByKey.has(key)) trackedByKey.set(key, entry);
    });
    for (const item of (Array.isArray(activeMaterialBoard) ? activeMaterialBoard : [])) {
        const key = norm(item?.categoryName);
        if (!key || seenKeys.has(key)) continue;
        seenKeys.add(key);
        orderedKeys.push(key);
    }
    for (const key of trackedByKey.keys()) {
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        orderedKeys.push(key);
    }

    const additions = [];
    for (const key of orderedKeys) {
        if (hiddenSet.has(key)) continue;
        const entry = trackedByKey.get(key);
        if (!entry) continue;
        const exact = Number(entry?.exactPrice || 0) || 0;
        const pkg = Number(entry?.packagePrice || 0) || 0;
        const fallback = Number(entry?.estimatedPrice || entry?.customPrice || 0) || 0;
        const unitPrice = exact > 0 ? exact : (pkg > 0 ? pkg : fallback);
        if (unitPrice <= 0) continue; // nothing to bill
        const categoryName = String(entry?.categoryName || "").trim();
        if (!categoryName) continue;
        if (isCategoryAlreadyCovered(categoryName)) continue;
        const productLabel = String(entry?.productTitle || entry?.productName || entry?.summary || "").trim();
        const description = productLabel
            ? `${categoryName} — ${productLabel}`
            : categoryName;
        additions.push({
            id: `mat-tracked-${key.replace(/\s+/g, "-")}`,
            description,
            qty: 1,
            unit: "forfait",
            unitPrice,
            note: ""
        });
    }
    if (additions.length === 0) return materialLines;
    return [...materialLines, ...additions];
}

/* Lines may carry alternate quotes via `priceOptions: [{id,label,unitPrice}]`.
   When present (length ≥ 2) the line is a "fork" — the selected option drives
   the active price; min/max drive the displayed range and the scenarios. */
function getLineOptions(line) {
    return Array.isArray(line?.priceOptions) ? line.priceOptions.filter((o) => o && o.id) : [];
}

function lineActivePrice(line) {
    const options = getLineOptions(line);
    if (options.length < 2) return Number(line?.unitPrice) || 0;
    const selectedId = line.selectedOptionId || options[0].id;
    const sel = options.find((o) => o.id === selectedId) || options[0];
    return Number(sel?.unitPrice) || 0;
}

function linePriceRange(line) {
    const options = getLineOptions(line);
    if (options.length < 2) {
        const p = Number(line?.unitPrice) || 0;
        return { min: p, max: p };
    }
    const prices = options.map((o) => Number(o.unitPrice) || 0);
    return { min: Math.min(...prices), max: Math.max(...prices) };
}

function lineHasOptions(line) {
    return getLineOptions(line).length >= 2;
}

function lineTotal(line) {
    return Math.round((Number(line?.qty) || 0) * lineActivePrice(line));
}

function lineTotalMin(line) {
    return Math.round((Number(line?.qty) || 0) * linePriceRange(line).min);
}

function lineTotalMax(line) {
    return Math.round((Number(line?.qty) || 0) * linePriceRange(line).max);
}

/* Optional contractor-discount on a single line. Stored as 0–100 number on
   line.discountPercent. The gross helpers (lineTotal*) stay unchanged so
   range cards & option scenarios keep showing the public price; the *Net*
   helpers below are used for the actual amount the client pays. */
function lineDiscountPercent(line) {
    const v = Number(line?.discountPercent);
    if (!Number.isFinite(v) || v <= 0) return 0;
    return Math.min(100, Math.max(0, v));
}
function lineDiscountFactor(line) {
    return 1 - lineDiscountPercent(line) / 100;
}
function lineActivePriceNet(line) {
    return lineActivePrice(line) * lineDiscountFactor(line);
}
function lineTotalNet(line) {
    return Math.round(lineTotal(line) * lineDiscountFactor(line));
}
function lineTotalMinNet(line) {
    return Math.round(lineTotalMin(line) * lineDiscountFactor(line));
}
function lineTotalMaxNet(line) {
    return Math.round(lineTotalMax(line) * lineDiscountFactor(line));
}
function sectionTotalNet(lines) {
    return lines.reduce((s, l) => s + lineTotalNet(l), 0);
}
function sectionTotalMinNet(lines) {
    return lines.reduce((s, l) => s + lineTotalMinNet(l), 0);
}
function sectionTotalMaxNet(lines) {
    return lines.reduce((s, l) => s + lineTotalMaxNet(l), 0);
}

function sectionTotal(lines) {
    return lines.reduce((sum, l) => sum + lineTotal(l), 0);
}

function sectionTotalMin(lines) {
    return lines.reduce((sum, l) => sum + lineTotalMin(l), 0);
}

function sectionTotalMax(lines) {
    return lines.reduce((sum, l) => sum + lineTotalMax(l), 0);
}

function sectionHasOptions(lines) {
    return Array.isArray(lines) && lines.some(lineHasOptions);
}

// ─── Section reducer ────────────────────────────────────────────────
function linesReducer(state, action) {
    switch (action.type) {
        case "UPDATE_LINE": {
            const { section, id, field, value } = action;
            return {
                ...state,
                [section]: state[section].map((l) =>
                    l.id === id ? { ...l, [field]: value } : l
                )
            };
        }
        case "ADD_LINE": {
            const { section, category } = action;
            const newId = `${section}-new-${Date.now()}`;
            const cleanedCategory = String(category || "").trim();
            return {
                ...state,
                [section]: [...state[section], { id: newId, description: "", qty: 1, unit: "forfait", unitPrice: 0, note: "", category: cleanedCategory }]
            };
        }
        case "ADD_LINE_FULL": {
            const { section, line } = action;
            if (!line) return state;
            return {
                ...state,
                [section]: [...state[section], { qty: 1, unit: "forfait", unitPrice: 0, note: "", description: "", category: "", ...line }]
            };
        }
        case "REMOVE_LINE": {
            const { section, id } = action;
            return {
                ...state,
                [section]: state[section].filter((l) => l.id !== id)
            };
        }
        case "REORDER_LINE": {
            const { section, fromId, toId, position } = action;
            if (!fromId || !toId || fromId === toId) return state;
            const arr = [...state[section]];
            const fromIdx = arr.findIndex((l) => l.id === fromId);
            if (fromIdx < 0) return state;
            const [moved] = arr.splice(fromIdx, 1);
            const toIdx = arr.findIndex((l) => l.id === toId);
            if (toIdx < 0) {
                arr.splice(fromIdx, 0, moved);
                return state;
            }
            const target = arr[toIdx];
            const insertAt = position === "after" ? toIdx + 1 : toIdx;
            const adoptCategory = String(target.category || "").trim();
            arr.splice(insertAt, 0, { ...moved, category: adoptCategory });
            return { ...state, [section]: arr };
        }
        case "REORDER_LINE_TO_CATEGORY": {
            const { section, fromId, category } = action;
            if (!fromId) return state;
            const arr = [...state[section]];
            const fromIdx = arr.findIndex((l) => l.id === fromId);
            if (fromIdx < 0) return state;
            const [moved] = arr.splice(fromIdx, 1);
            const cleaned = String(category || "").trim();
            // Insert at end of that category bucket (keep section order otherwise)
            let insertAt = arr.length;
            for (let i = arr.length - 1; i >= 0; i -= 1) {
                if (String(arr[i].category || "").trim() === cleaned) {
                    insertAt = i + 1;
                    break;
                }
            }
            arr.splice(insertAt, 0, { ...moved, category: cleaned });
            return { ...state, [section]: arr };
        }
        case "ADD_PRICE_OPTION": {
            const { section, id } = action;
            return {
                ...state,
                [section]: state[section].map((l) => {
                    if (l.id !== id) return l;
                    const existing = Array.isArray(l.priceOptions) ? l.priceOptions : [];
                    const seeded = existing.length === 0
                        ? [{ id: `${id}-opt-1`, label: "Option 1", unitPrice: Number(l.unitPrice) || 0 }]
                        : existing;
                    /* Build a guaranteed-unique id even if the user clicks the
                       button several times within the same millisecond. */
                    const usedIds = new Set(seeded.map((o) => o.id));
                    let n = seeded.length + 1;
                    let newId = `${id}-opt-${n}`;
                    while (usedIds.has(newId)) {
                        n += 1;
                        newId = `${id}-opt-${n}`;
                    }
                    const newOpt = { id: newId, label: `Option ${seeded.length + 1}`, unitPrice: 0 };
                    const priceOptions = [...seeded, newOpt];
                    const selectedOptionId = l.selectedOptionId || priceOptions[0].id;
                    const sel = priceOptions.find((o) => o.id === selectedOptionId) || priceOptions[0];
                    return { ...l, priceOptions, selectedOptionId, unitPrice: Number(sel.unitPrice) || 0 };
                })
            };
        }
        case "UPDATE_PRICE_OPTION": {
            const { section, id, optionId, field, value } = action;
            return {
                ...state,
                [section]: state[section].map((l) => {
                    if (l.id !== id) return l;
                    const priceOptions = (l.priceOptions || []).map((o) =>
                        o.id === optionId ? { ...o, [field]: value } : o
                    );
                    const selectedId = l.selectedOptionId || priceOptions[0]?.id;
                    const sel = priceOptions.find((o) => o.id === selectedId);
                    return {
                        ...l,
                        priceOptions,
                        unitPrice: sel ? (Number(sel.unitPrice) || 0) : (Number(l.unitPrice) || 0)
                    };
                })
            };
        }
        case "REMOVE_PRICE_OPTION": {
            const { section, id, optionId } = action;
            return {
                ...state,
                [section]: state[section].map((l) => {
                    if (l.id !== id) return l;
                    const filtered = (l.priceOptions || []).filter((o) => o.id !== optionId);
                    if (filtered.length <= 1) {
                        // Collapse back to a single price line.
                        const last = filtered[0];
                        return {
                            ...l,
                            priceOptions: undefined,
                            selectedOptionId: undefined,
                            unitPrice: last ? (Number(last.unitPrice) || 0) : (Number(l.unitPrice) || 0)
                        };
                    }
                    const selectedId = l.selectedOptionId === optionId ? filtered[0].id : l.selectedOptionId;
                    const sel = filtered.find((o) => o.id === selectedId) || filtered[0];
                    return {
                        ...l,
                        priceOptions: filtered,
                        selectedOptionId: selectedId,
                        unitPrice: Number(sel.unitPrice) || 0
                    };
                })
            };
        }
        case "SELECT_PRICE_OPTION": {
            const { section, id, optionId } = action;
            return {
                ...state,
                [section]: state[section].map((l) => {
                    if (l.id !== id) return l;
                    const sel = (l.priceOptions || []).find((o) => o.id === optionId);
                    if (!sel) return l;
                    return { ...l, selectedOptionId: optionId, unitPrice: Number(sel.unitPrice) || 0 };
                })
            };
        }
        case "COLLAPSE_TO_SELECTED": {
            // Drop priceOptions from this line and keep only the selected unitPrice.
            const { section, id } = action;
            return {
                ...state,
                [section]: state[section].map((l) => {
                    if (l.id !== id) return l;
                    const opts = Array.isArray(l.priceOptions) ? l.priceOptions : [];
                    if (opts.length < 2) return l;
                    const sel = opts.find((o) => o.id === l.selectedOptionId) || opts[0];
                    return {
                        ...l,
                        priceOptions: undefined,
                        selectedOptionId: undefined,
                        unitPrice: Number(sel?.unitPrice) || Number(l.unitPrice) || 0
                    };
                })
            };
        }
        case "COLLAPSE_ALL_TO_SELECTED": {
            // Strip priceOptions everywhere; keep only the selected price per line.
            const stripSection = (rows) => rows.map((l) => {
                const opts = Array.isArray(l.priceOptions) ? l.priceOptions : [];
                if (opts.length < 2) return l;
                const sel = opts.find((o) => o.id === l.selectedOptionId) || opts[0];
                return {
                    ...l,
                    priceOptions: undefined,
                    selectedOptionId: undefined,
                    unitPrice: Number(sel?.unitPrice) || Number(l.unitPrice) || 0
                };
            });
            return {
                labor: stripSection(state.labor || []),
                material: stripSection(state.material || []),
                misc: stripSection(state.misc || [])
            };
        }
        case "DEDUP_MATERIAL_LINES": {
            // Group lines by normalized (description without "— variant"). Keep the
            // entry with the highest unitPrice; drop entries that have no price.
            const norm = (s) => String(s || "")
                .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
                .toLowerCase().split(" — ")[0].replace(/\s+/g, " ").trim();
            const groups = new Map();
            for (const l of state.material) {
                const key = `${norm(l.category)}||${norm(l.description)}`;
                if (!groups.has(key)) groups.set(key, []);
                groups.get(key).push(l);
            }
            const winners = [];
            for (const rows of groups.values()) {
                const sorted = [...rows].sort((a, b) => (Number(b.unitPrice) || 0) - (Number(a.unitPrice) || 0));
                const winner = sorted[0];
                if ((Number(winner.unitPrice) || 0) > 0) winners.push(winner);
            }
            // Preserve original order based on first-occurrence
            const orderIndex = new Map();
            state.material.forEach((l, i) => {
                if (!orderIndex.has(l.id)) orderIndex.set(l.id, i);
            });
            winners.sort((a, b) => (orderIndex.get(a.id) || 0) - (orderIndex.get(b.id) || 0));
            return { ...state, material: winners };
        }
        case "RESET":
            return action.payload;
        default:
            return state;
    }
}

// ─── Photo upload slot ────────────────────────────────────────────
/* Downscale to a sane size before persisting. Native phone photos are often
   3000×4000 (~5–10 MB encoded as base64) — three of those overflow both the
   debounced submissionDraft payload and any localStorage quota, which is why
   plan photos appeared to "not save". 1600 px on the long edge + JPEG 0.85
   keeps each plan photo well under 400 KB. */
const PHOTO_MAX_DIM = 1600;
const PHOTO_JPEG_QUALITY = 0.85;
function compressPhotoDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("read failed"));
        reader.onload = (ev) => {
            const src = ev.target.result;
            if (typeof src !== "string") { resolve(null); return; }
            const img = new Image();
            img.onerror = () => resolve(src); // fallback: keep original
            img.onload = () => {
                try {
                    const longest = Math.max(img.width, img.height);
                    const scale = longest > PHOTO_MAX_DIM ? PHOTO_MAX_DIM / longest : 1;
                    const w = Math.round(img.width * scale);
                    const h = Math.round(img.height * scale);
                    if (scale === 1 && (file?.size || 0) < 600 * 1024) {
                        resolve(src);
                        return;
                    }
                    const canvas = document.createElement("canvas");
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext("2d");
                    if (!ctx) { resolve(src); return; }
                    ctx.drawImage(img, 0, 0, w, h);
                    const out = canvas.toDataURL("image/jpeg", PHOTO_JPEG_QUALITY);
                    resolve(out || src);
                } catch (_e) {
                    resolve(src);
                }
            };
            img.src = src;
        };
        reader.readAsDataURL(file);
    });
}

const PhotoSlot = memo(function PhotoSlot({ label, dataUrl, onChange, slotClass }) {
    const inputRef = useRef(null);
    const handleFile = useCallback(async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        try {
            const compressed = await compressPhotoDataUrl(file);
            if (compressed) onChange(compressed);
        } catch (_err) {
            /* fallback to raw read on unexpected failure */
            const reader = new FileReader();
            reader.onload = (ev) => onChange(ev.target.result);
            reader.readAsDataURL(file);
        }
    }, [onChange]);
    return (
        <div className={`sub-photo-slot${slotClass ? ` ${slotClass}` : ""}`} onClick={() => inputRef.current?.click()}>
            {dataUrl
                ? <img src={dataUrl} alt={label} className="sub-photo-img" />
                : <div className="sub-photo-empty"><span className="sub-photo-plus">+</span><span className="sub-photo-label">{label}</span></div>
            }
            <span className="sub-photo-badge">{label}</span>
            {dataUrl && (
                <button className="sub-photo-clear no-print" type="button"
                    onClick={(e) => { e.stopPropagation(); onChange(null); }} title="Retirer">×</button>
            )}
            <input ref={inputRef} type="file" accept="image/*" className="sub-photo-input" onChange={handleFile} />
        </div>
    );
});

// ─── Share link + QR code block ──────────────────────────────────────
//
// Lets the contractor paste a public link (Dropbox / Google Drive / YouTube /
// any URL) pointing to extra photos or a video walkthrough of the project,
// and renders a QR code so the printed/PDF submission can be scanned by the
// client. The QR is generated 100% client-side with the `qrcode` package
// (lazy-loaded), so it works even when the laptop is offline — only the
// destination URL itself needs to be reachable from the client's phone
// when they scan it.
const ShareQrBlock = memo(function ShareQrBlock({ url, label, onUrlChange, onLabelChange, language }) {
    const [qrDataUrl, setQrDataUrl] = useState("");
    const [error, setError] = useState("");
    const trimmed = String(url || "").trim();
    const tx = (en, fr) => (language === "en" ? en : fr);

    useEffect(() => {
        let cancelled = false;
        if (!trimmed) { setQrDataUrl(""); setError(""); return; }
        import("qrcode")
            .then((mod) => {
                const toDataURL = mod.toDataURL || mod.default?.toDataURL;
                if (typeof toDataURL !== "function") {
                    if (!cancelled) setError("qrcode module unavailable");
                    return;
                }
                return toDataURL(trimmed, {
                    errorCorrectionLevel: "M",
                    margin: 1,
                    width: 360,
                    color: { dark: "#1a1308", light: "#ffffff" }
                });
            })
            .then((d) => { if (!cancelled && d) { setQrDataUrl(d); setError(""); } })
            .catch((e) => { if (!cancelled) { setQrDataUrl(""); setError(e?.message || "QR error"); } });
        return () => { cancelled = true; };
    }, [trimmed]);

    return (
        <div className="sub-share-qr">
            <p className="sub-section-eyebrow">{tx("Project gallery & video", "Galerie & vidéo du projet")}</p>
            <span className="sub-share-qr-corner">{tx("Scan ↗", "Scannez ↗")}</span>
            <div className="sub-share-qr-row">
                {trimmed && qrDataUrl ? (
                    <img className="sub-share-qr-image" src={qrDataUrl} alt={tx("QR code to project gallery", "Code QR vers la galerie du projet")} />
                ) : (
                    <div className="sub-share-qr-image sub-share-qr-image--empty">
                        <span>{tx("Paste a link to generate the QR code", "Colle un lien pour générer le code QR")}</span>
                    </div>
                )}
                <div className="sub-share-qr-body">
                    <strong className="sub-share-qr-title">{label || tx("Photos & video of the project", "Photos & vidéo du projet")}</strong>
                    <p className="sub-share-qr-hint">{tx(
                        "Scan with a phone camera to open the gallery (Dropbox, Google Drive, YouTube…).",
                        "Scanner avec l'appareil photo du téléphone pour ouvrir la galerie (Dropbox, Google Drive, YouTube…)."
                    )}</p>
                    <div className="sub-share-qr-tags">
                        <span className="sub-share-qr-tag">{tx("Before", "Avant")}</span>
                        <span className="sub-share-qr-tag">{tx("After", "Après")}</span>
                        <span className="sub-share-qr-tag">{tx("Video", "Vidéo")}</span>
                        <span className="sub-share-qr-tag">{tx("Plans", "Plans")}</span>
                    </div>
                    {trimmed ? (
                        <a className="sub-share-qr-link" href={trimmed} target="_blank" rel="noopener noreferrer">{trimmed}</a>
                    ) : null}
                    {error ? <span className="sub-share-qr-error no-print">⚠ {error}</span> : null}
                    <div className="sub-share-qr-controls no-print">
                        <input
                            type="text"
                            className="sub-share-qr-input"
                            value={label || ""}
                            placeholder={tx("Label (e.g. Photos & video)", "Étiquette (ex. Photos & vidéo)")}
                            onChange={(e) => onLabelChange(e.target.value)}
                        />
                        <input
                            type="url"
                            className="sub-share-qr-input"
                            value={url || ""}
                            placeholder="https://… (Dropbox, Drive, YouTube)"
                            onChange={(e) => onUrlChange(e.target.value)}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
});

// ─── Google Review QR block ──────────────────────────────────────────
//
// Compact gold-tone QR card that points to the contractor's Google review
// page (or any review platform URL). Rendered under the company contact
// block on the submission so the printed/PDF copy invites the client to
// leave a review by simply scanning the code.
const GoogleReviewQrBlock = memo(function GoogleReviewQrBlock({ url, language }) {
    const [qrDataUrl, setQrDataUrl] = useState("");
    const trimmed = String(url || "").trim();
    const tx = (en, fr) => (language === "en" ? en : fr);

    useEffect(() => {
        let cancelled = false;
        if (!trimmed) { setQrDataUrl(""); return; }
        import("qrcode")
            .then((mod) => {
                const toDataURL = mod.toDataURL || mod.default?.toDataURL;
                if (typeof toDataURL !== "function") return;
                return toDataURL(trimmed, {
                    errorCorrectionLevel: "M",
                    margin: 1,
                    width: 320,
                    color: { dark: "#1a1308", light: "#ffffff" }
                });
            })
            .then((d) => { if (!cancelled && d) setQrDataUrl(d); })
            .catch(() => { if (!cancelled) setQrDataUrl(""); });
        return () => { cancelled = true; };
    }, [trimmed]);

    if (!trimmed) return null;
    return (
        <div className="sub-review-qr">
            {qrDataUrl ? (
                <img className="sub-review-qr-image" src={qrDataUrl} alt={tx("Google review QR code", "Code QR avis Google")} />
            ) : (
                <div className="sub-review-qr-image" aria-hidden="true" />
            )}
            <div className="sub-review-qr-body">
                <span className="sub-review-qr-stars" aria-hidden="true">★★★★★</span>
                <strong className="sub-review-qr-title">{tx("Loved our work?", "Vous avez aimé notre travail ?")}</strong>
                <p className="sub-review-qr-hint">{tx(
                    "Scan to leave us a Google review — it only takes 30 seconds.",
                    "Scannez pour nous laisser un avis Google — 30 secondes suffisent."
                )}</p>
                <a className="sub-review-qr-link" href={trimmed} target="_blank" rel="noopener noreferrer">{tx("Open review page", "Ouvrir la page d'avis")}</a>
            </div>
            <p className="sub-review-qr-incentive">
                <span className="sub-review-qr-incentive-icon" aria-hidden="true">🎁</span>
                <span>
                    <strong>{tx("We work hard to earn your satisfaction.", "Nous travaillons fort pour vous assister et atteindre votre satisfaction.")}</strong>{" "}
                    {tx(
                        "Ask the residents of your address to leave us a positive review and receive ",
                        "Demandez aux résidents de votre adresse de nous laisser un avis positif et obtenez "
                    )}
                    <strong className="sub-review-qr-incentive-amount">100&nbsp;$</strong>
                    {tx(" off the final price.", " de rabais sur le prix final.")}
                </span>
            </p>
        </div>
    );
});

// ─── Rich text editor (gras / italique / souligné / police / taille) ──
//
// Lightweight contentEditable editor that:
//  • stores its content as HTML in `value`
//  • accepts plain-text legacy values (auto-converts \n → <br>)
//  • exposes a small toolbar (Bold/Italic/Underline + font family + size)
//  • plays nicely with html2canvas: we mark the host with .sub-rich-block
//    so the PDF stylesheet styles it consistently.
//
// We intentionally avoid pulling in a heavy WYSIWYG dependency — this is
// ~80 lines and covers every formatting need users have asked for.
function isHtmlString(value) {
    if (typeof value !== "string") return false;
    return /<\/?[a-z][^>]*>/i.test(value);
}
function plainTextToHtml(value) {
    if (!value) return "";
    const escaped = String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    return escaped.replace(/\r?\n/g, "<br>");
}
const RICH_FONT_FAMILIES = [
    { label: "Inter (sans)", value: "'Inter', system-ui, sans-serif" },
    { label: "Cormorant (serif)", value: "'Cormorant Garamond', 'Instrument Serif', Georgia, serif" },
    { label: "Sora", value: "'Sora', sans-serif" },
    { label: "Georgia", value: "Georgia, serif" },
    { label: "Times", value: "'Times New Roman', Times, serif" },
    { label: "Arial", value: "Arial, Helvetica, sans-serif" },
    { label: "Courier", value: "'Courier New', Courier, monospace" },
];
const RICH_FONT_SIZES = ["10px", "11px", "12px", "13px", "14px", "15px", "16px", "18px", "20px", "24px", "28px"];

const RichTextArea = memo(function RichTextArea({
    value,
    onChange,
    placeholder = "",
    className = "",
    minHeight = 120,
}) {
    const editorRef = useRef(null);
    const lastValueRef = useRef("");
    const [isFocused, setIsFocused] = useState(false);

    /* Sync external value into the editor when it differs from what the
       editor currently shows (avoids stomping the caret on every keystroke). */
    useEffect(() => {
        const node = editorRef.current;
        if (!node) return;
        const incoming = isHtmlString(value) ? (value || "") : plainTextToHtml(value);
        if (incoming !== node.innerHTML && incoming !== lastValueRef.current) {
            node.innerHTML = incoming;
            lastValueRef.current = incoming;
        }
    }, [value]);

    /* execCommand needs styleWithCSS so font/size produce inline styles
       (rather than deprecated <font> tags). Set once on first focus. */
    const ensureStyleWithCss = useCallback(() => {
        try { document.execCommand("styleWithCSS", false, true); } catch (_) {}
    }, []);

    const runCommand = useCallback((command, arg) => {
        ensureStyleWithCss();
        const node = editorRef.current;
        if (!node) return;
        node.focus();
        try { document.execCommand(command, false, arg); } catch (_) {}
        const html = node.innerHTML;
        lastValueRef.current = html;
        onChange?.(html);
    }, [ensureStyleWithCss, onChange]);

    const applyFontFamily = useCallback((family) => {
        if (!family) return;
        runCommand("fontName", family);
    }, [runCommand]);

    const applyFontSize = useCallback((size) => {
        if (!size) return;
        ensureStyleWithCss();
        const node = editorRef.current;
        if (!node) return;
        node.focus();
        /* execCommand('fontSize') only accepts 1–7. We wrap the selection
           manually so we can use real px values. */
        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
            /* No selection → set size as a default for subsequent typing
               by inserting a styled empty span. */
            const span = document.createElement("span");
            span.style.fontSize = size;
            span.appendChild(document.createTextNode("\u200B"));
            const range = selection?.getRangeAt(0);
            if (range) {
                range.insertNode(span);
                range.setStart(span.firstChild, 1);
                range.setEnd(span.firstChild, 1);
                selection.removeAllRanges();
                selection.addRange(range);
            }
        } else {
            const range = selection.getRangeAt(0);
            const span = document.createElement("span");
            span.style.fontSize = size;
            try {
                span.appendChild(range.extractContents());
                range.insertNode(span);
                range.selectNodeContents(span);
                selection.removeAllRanges();
                selection.addRange(range);
            } catch (_) { /* ignore */ }
        }
        const html = node.innerHTML;
        lastValueRef.current = html;
        onChange?.(html);
    }, [ensureStyleWithCss, onChange]);

    const handleInput = useCallback(() => {
        const node = editorRef.current;
        if (!node) return;
        const html = node.innerHTML;
        lastValueRef.current = html;
        onChange?.(html);
    }, [onChange]);

    const handlePaste = useCallback((e) => {
        /* Strip pasted formatting that would break our typography
           (Word/Google Docs styles, classes, etc.). Keep line breaks. */
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData)?.getData("text/plain") || "";
        const html = plainTextToHtml(text);
        try { document.execCommand("insertHTML", false, html); } catch (_) {}
        const node = editorRef.current;
        if (node) {
            lastValueRef.current = node.innerHTML;
            onChange?.(node.innerHTML);
        }
    }, [onChange]);

    const isEmpty = !value || (typeof value === "string" && value.replace(/<[^>]+>/g, "").trim() === "");

    return (
        <div className={`sub-rich-wrap ${className}`}>
            <div className="sub-rich-toolbar" onMouseDown={(e) => e.preventDefault()}>
                <button type="button" className="sub-rich-btn" title="Gras (Ctrl+B)"
                    onClick={() => runCommand("bold")}><b>B</b></button>
                <button type="button" className="sub-rich-btn" title="Italique (Ctrl+I)"
                    onClick={() => runCommand("italic")}><i>I</i></button>
                <button type="button" className="sub-rich-btn" title="Souligné (Ctrl+U)"
                    onClick={() => runCommand("underline")}><u>U</u></button>
                <span className="sub-rich-sep" />
                <select className="sub-rich-select" defaultValue=""
                    onChange={(e) => { applyFontFamily(e.target.value); e.target.value = ""; }}
                    title="Police">
                    <option value="" disabled>Police</option>
                    {RICH_FONT_FAMILIES.map((f) => (
                        <option key={f.label} value={f.value}>{f.label}</option>
                    ))}
                </select>
                <select className="sub-rich-select sub-rich-select--sm" defaultValue=""
                    onChange={(e) => { applyFontSize(e.target.value); e.target.value = ""; }}
                    title="Taille">
                    <option value="" disabled>Taille</option>
                    {RICH_FONT_SIZES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                    ))}
                </select>
                <span className="sub-rich-sep" />
                <button type="button" className="sub-rich-btn" title="Liste à puces"
                    onClick={() => runCommand("insertUnorderedList")}>•</button>
                <button type="button" className="sub-rich-btn" title="Effacer le formatage"
                    onClick={() => runCommand("removeFormat")}>⌫</button>
            </div>
            <div
                ref={editorRef}
                className="sub-rich-editor"
                contentEditable
                suppressContentEditableWarning
                onInput={handleInput}
                onPaste={handlePaste}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                style={{ minHeight: `${minHeight}px` }}
                spellCheck={true}
            />
            {isEmpty && !isFocused && (
                <div className="sub-rich-placeholder">{placeholder}</div>
            )}
        </div>
    );
});

// ─── Material board rows ───────────────────────────────────────────
function buildMaterialRows(activeMaterialBoard, activeTrackedMaterialProducts, hiddenCategoryKeys = []) {
    /* The submission's "Matériaux sélectionnés" must mirror the planche:
       every tracked product that is currently visible on the board appears
       here. The board surface is the union of (board card canonical keys)
       ∪ (tracked entry canonical keys), minus the cards the user hid via
       the ✕ button. Tracked entries dedupe by canonical key — last write
       wins so the most recent edit is what's shown. */
    const hiddenSet = new Set(
        (Array.isArray(hiddenCategoryKeys) ? hiddenCategoryKeys : [])
            .map((key) => String(key || "").toLowerCase().trim())
            .filter(Boolean)
    );

    /* Index tracked entries by canonical key (later entries win). */
    const trackedByKey = new Map();
    const trackedKeyOrder = [];
    for (const entry of (Array.isArray(activeTrackedMaterialProducts) ? activeTrackedMaterialProducts : [])) {
        const canonicalKey = normalizeTrackedBoardCategoryName(entry?.categoryName || "");
        if (!canonicalKey) continue;
        if (!trackedByKey.has(canonicalKey)) trackedKeyOrder.push(canonicalKey);
        trackedByKey.set(canonicalKey, entry);
    }

    /* Walk the board first to preserve its order, then append any tracked
       entries that aren't already represented (the "promoted" extras the
       planche shows when a tracked product has no matching board card). */
    const orderedKeys = [];
    const seenKeys = new Set();
    for (const item of (Array.isArray(activeMaterialBoard) ? activeMaterialBoard : [])) {
        const canonicalKey = normalizeTrackedBoardCategoryName(item?.categoryName || "");
        if (!canonicalKey || seenKeys.has(canonicalKey)) continue;
        seenKeys.add(canonicalKey);
        orderedKeys.push(canonicalKey);
    }
    for (const canonicalKey of trackedKeyOrder) {
        if (seenKeys.has(canonicalKey)) continue;
        seenKeys.add(canonicalKey);
        orderedKeys.push(canonicalKey);
    }

    const rows = [];
    for (const canonicalKey of orderedKeys) {
        if (hiddenSet.has(canonicalKey)) continue;
        const entry = trackedByKey.get(canonicalKey);
        if (!entry) continue; // no tracked product → don't render a placeholder

        const exactPrice = Number(entry?.exactPrice || 0) || 0;
        const packagePrice = Number(entry?.packagePrice || 0) || 0;
        const fallbackPrice = Number(entry?.estimatedPrice || entry?.customPrice || 0) || 0;
        const price = exactPrice > 0 ? exactPrice : (packagePrice > 0 ? packagePrice : fallbackPrice);

        const rawUrl = String(entry?.sourceUrl || entry?.url || entry?.productUrl || "").trim();
        const merchantUrl = rawUrl && !rawUrl.startsWith("manual:") ? rawUrl : "";

        const imageCandidates = [
            entry?.sourceImage,
            entry?.imageDataUrl,
            entry?.imageThumbnailUrl,
            entry?.productImage,
            entry?.imageUrl,
            entry?.thumbnail,
            entry?.previewImage,
            ...(Array.isArray(entry?.sourceImageCandidates) ? entry.sourceImageCandidates : []),
            ...(Array.isArray(entry?.imageCandidates) ? entry.imageCandidates : []),
        ];
        const imageUrl = imageCandidates
            .map((candidate) => String(candidate || "").trim())
            .find((candidate) => candidate.length > 0) || "";

        const description = String(
            entry?.productTitle
            || entry?.productName
            || entry?.summary
            || ""
        ).trim();

        if (!imageUrl && !description && price <= 0) continue;

        rows.push({
            id: `tracked-${canonicalKey}`,
            category: entry.categoryName || "",
            description,
            imageUrl,
            merchantUrl,
            price
        });
    }
    return rows;
}

// ─── Budget breakdown donut chart (Labour / Materials / Supplements) ─
const BudgetBreakdownChart = memo(function BudgetBreakdownChart({
    laborTotal, materialTotal, miscTotal, subtotal, language, primaryColor, accentColor
}) {
    const total = Math.max(1, subtotal);
    const segments = [
        { key: "labor", label: language === "en" ? "Labour" : "Main-d'œuvre", value: laborTotal, color: primaryColor || "#c8960c" },
        { key: "material", label: language === "en" ? "Materials" : "Matériaux", value: materialTotal, color: accentColor || "#1f2937" },
        { key: "misc", label: language === "en" ? "Supplements" : "Suppléments", value: miscTotal, color: "#94a3b8" }
    ].filter((s) => s.value > 0);

    // Donut geometry
    const size = 220;
    const stroke = 36;
    const radius = (size - stroke) / 2;
    const cx = size / 2;
    const cy = size / 2;
    const circumference = 2 * Math.PI * radius;

    let offset = 0;
    const arcs = segments.map((seg) => {
        const fraction = seg.value / total;
        const length = circumference * fraction;
        const arc = {
            ...seg,
            fraction,
            percent: Math.round(fraction * 100),
            dasharray: `${length} ${circumference - length}`,
            dashoffset: -offset
        };
        offset += length;
        return arc;
    });

    return (
        <section className="sub-budget-chart-section">
            <p className="sub-section-eyebrow">
                {language === "en" ? "Budget breakdown" : "Répartition du budget"}
            </p>
            <div className="sub-budget-chart">
                <svg className="sub-budget-chart-svg" viewBox={`0 0 ${size} ${size}`} role="img"
                    aria-label={language === "en" ? "Budget breakdown chart" : "Diagramme de répartition du budget"}>
                    <circle cx={cx} cy={cy} r={radius} fill="none" stroke="rgba(148,163,184,0.18)" strokeWidth={stroke} />
                    {arcs.map((a) => (
                        <circle
                            key={a.key}
                            cx={cx} cy={cy} r={radius}
                            fill="none"
                            stroke={a.color}
                            strokeWidth={stroke}
                            strokeDasharray={a.dasharray}
                            strokeDashoffset={a.dashoffset}
                            transform={`rotate(-90 ${cx} ${cy})`}
                            style={{ transition: "stroke-dasharray 320ms ease, stroke-dashoffset 320ms ease" }}
                        />
                    ))}
                    <text x={cx} y={cy - 6} textAnchor="middle" className="sub-budget-chart-total-label">
                        {language === "en" ? "Subtotal" : "Sous-total"}
                    </text>
                    <text x={cx} y={cy + 18} textAnchor="middle" className="sub-budget-chart-total-value">
                        {formatCAD(subtotal)}
                    </text>
                </svg>
                <ul className="sub-budget-chart-legend">
                    {arcs.map((a) => (
                        <li key={a.key} className="sub-budget-chart-legend-item">
                            <span className="sub-budget-chart-swatch" style={{ background: a.color }} aria-hidden="true" />
                            <span className="sub-budget-chart-legend-label">{a.label}</span>
                            <span className="sub-budget-chart-legend-percent">{a.percent}%</span>
                            <span className="sub-budget-chart-legend-value">{formatCAD(a.value)}</span>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
});

// ─── Individual editable line row ───────────────────────────────────
const LineRow = memo(function LineRow({ line, section, onUpdate, onRemove, dispatch, language, computeOptionBillTotal, taxesIncluded, onLineDragStart, onLineDragOver, onLineDrop, onLineDragEnd, dropIndicator }) {
    const tx = (label) => translateUiLabel(language, label);
    const options = getLineOptions(line);
    const hasOptions = options.length >= 2;
    const range = linePriceRange(line);
    const totalMin = lineTotalMin(line);
    const totalMax = lineTotalMax(line);
    const totalActive = lineTotal(line);
    const selectedId = line.selectedOptionId || options[0]?.id;
    const [dragArmed, setDragArmed] = useState(false);

    const onAddOption = () => dispatch({ type: "ADD_PRICE_OPTION", section, id: line.id });
    const onUpdateOption = (optionId, field, value) =>
        dispatch({ type: "UPDATE_PRICE_OPTION", section, id: line.id, optionId, field, value });
    const onRemoveOption = (optionId) =>
        dispatch({ type: "REMOVE_PRICE_OPTION", section, id: line.id, optionId });
    const onSelectOption = (optionId) =>
        dispatch({ type: "SELECT_PRICE_OPTION", section, id: line.id, optionId });

    const handleDragStart = (e) => {
        if (!dragArmed) { e.preventDefault(); return; }
        e.dataTransfer.effectAllowed = "move";
        try { e.dataTransfer.setData("text/plain", line.id); } catch (_) {}
        if (onLineDragStart) onLineDragStart(line.id);
    };
    const handleDragOver = (e) => {
        if (onLineDragOver) onLineDragOver(line.id, e);
    };
    const handleDrop = (e) => {
        e.preventDefault();
        if (onLineDrop) onLineDrop(line.id);
        setDragArmed(false);
    };
    const handleDragEnd = () => {
        setDragArmed(false);
        if (onLineDragEnd) onLineDragEnd();
    };

    const dropClass = dropIndicator === "before"
        ? " sub-line-row--drop-before"
        : dropIndicator === "after"
            ? " sub-line-row--drop-after"
            : "";

    return (
        <>
        <tr
            className={`sub-line-row${dropClass}`}
            draggable={dragArmed}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onDragEnd={handleDragEnd}
        >
            <td className="sub-cell sub-cell--desc">
                <span
                    className="sub-drag-handle no-print"
                    onMouseDown={() => setDragArmed(true)}
                    onMouseUp={() => setDragArmed(false)}
                    onMouseLeave={() => setDragArmed(false)}
                    title={language === "en" ? "Drag to reorder" : "Glisser pour déplacer"}
                    aria-label="drag"
                >⋮⋮</span>
                <input
                    className="sub-inline-input"
                    type="text"
                    value={line.description}
                    onChange={(e) => onUpdate(section, line.id, "description", e.target.value)}
                    placeholder={tx("Description du poste")}
                />
            </td>
            <td className="sub-cell sub-cell--qty">
                <input
                    className="sub-inline-input sub-inline-input--num"
                    type="number"
                    min="0"
                    step="0.5"
                    value={line.qty}
                    onChange={(e) => onUpdate(section, line.id, "qty", e.target.value)}
                />
            </td>
            <td className="sub-cell sub-cell--unit">
                <input
                    className="sub-inline-input"
                    type="text"
                    value={line.unit}
                    onChange={(e) => onUpdate(section, line.id, "unit", e.target.value)}
                    placeholder="un."
                />
            </td>
            <td className="sub-cell sub-cell--price">
                {hasOptions ? (
                    <span className="sub-line-range">
                        {tx("entre")} {formatCAD(range.min)} {tx("et")} {formatCAD(range.max)}
                    </span>
                ) : (
                    <input
                        className="sub-inline-input sub-inline-input--num"
                        type="number"
                        min="0"
                        step="10"
                        value={line.unitPrice}
                        onChange={(e) => onUpdate(section, line.id, "unitPrice", e.target.value)}
                    />
                )}
                <button
                    className="sub-add-option-btn no-print"
                    type="button"
                    onClick={onAddOption}
                    title={tx("Ajouter une option de prix")}
                >
                    {hasOptions ? `+ ${tx("option")}` : `+ ${tx("options")}`}
                </button>
                <span className="sub-discount-input-wrap no-print" title={language === "en" ? "Contractor discount on this line (%)" : "Escompte entrepreneur sur cette ligne (%)"}>
                    <input
                        className="sub-inline-input sub-inline-input--num sub-discount-input"
                        type="number"
                        min="0"
                        max="100"
                        step="1"
                        value={line.discountPercent ?? ""}
                        onChange={(e) => onUpdate(section, line.id, "discountPercent", e.target.value)}
                        placeholder="0"
                    />
                    <span className="sub-discount-suffix">% {language === "en" ? "off" : "rabais"}</span>
                </span>
            </td>
            <td className="sub-cell sub-cell--total">
                {(() => {
                    const discount = lineDiscountPercent(line);
                    const totalNetActive = lineTotalNet(line);
                    const totalMinNet = lineTotalMinNet(line);
                    const totalMaxNet = lineTotalMaxNet(line);
                    if (hasOptions) {
                        const grossText = totalMin === totalMax ? formatCAD(totalActive) : `${formatCAD(totalMin)} – ${formatCAD(totalMax)}`;
                        const netText = totalMinNet === totalMaxNet ? formatCAD(totalNetActive) : `${formatCAD(totalMinNet)} – ${formatCAD(totalMaxNet)}`;
                        return discount > 0 ? (
                            <>
                                <span className="sub-line-total sub-line-total--gross-strike">{grossText}</span>
                                <span className="sub-line-total sub-line-total--net">{netText}</span>
                                <span className="sub-line-discount-tag">−{discount}%</span>
                            </>
                        ) : (
                            <span className="sub-line-total sub-line-total--range">{grossText}</span>
                        );
                    }
                    return discount > 0 ? (
                        <>
                            <span className="sub-line-total sub-line-total--gross-strike">{formatCAD(totalActive)}</span>
                            <span className="sub-line-total sub-line-total--net">{formatCAD(totalNetActive)}</span>
                            <span className="sub-line-discount-tag">−{discount}%</span>
                        </>
                    ) : (
                        <span className="sub-line-total">{formatCAD(totalActive)}</span>
                    );
                })()}
            </td>
            <td className="sub-cell sub-cell--actions">
                <button
                    className="sub-remove-btn"
                    type="button"
                    onClick={() => onRemove(section, line.id)}
                    title={tx("Supprimer la ligne")}
                    aria-label={tx("Supprimer")}
                >
                    ×
                </button>
            </td>
        </tr>
        {hasOptions && (
            <tr className="sub-line-options-row">
                <td colSpan={6} className="sub-line-options-cell">
                    <div className="sub-line-options">
                        <div className="sub-line-options-header no-print">
                            <span className="sub-line-options-eyebrow">{tx("Options de prix")}</span>
                            <button
                                type="button"
                                className="sub-collapse-line-options-btn"
                                onClick={() => dispatch({ type: "COLLAPSE_TO_SELECTED", section, id: line.id })}
                                title={language === "en" ? "Keep only the selected price" : "Garder seulement le prix sélectionné"}
                            >
                                {language === "en" ? "Keep only selected" : "Garder seulement celle-ci"}
                            </button>
                        </div>
                        {options.map((opt, idx) => {
                            const optTotal = Math.round((Number(line.qty) || 0) * (Number(opt.unitPrice) || 0));
                            const isSelected = opt.id === selectedId;
                            return (
                                <div
                                    key={opt.id}
                                    className={`sub-price-option${isSelected ? " sub-price-option--selected" : ""}`}
                                >
                                    <label className="sub-price-option-radio no-print" title={tx("Choisir cette option")}>
                                        <input
                                            type="radio"
                                            name={`opt-${line.id}`}
                                            checked={isSelected}
                                            onChange={() => onSelectOption(opt.id)}
                                        />
                                    </label>
                                    <span className="sub-price-option-print-checkbox print-only" aria-hidden="true">☐</span>
                                    <span className="sub-price-option-num">{`Option ${idx + 1}`}</span>
                                    <input
                                        className="sub-inline-input sub-price-option-label"
                                        type="text"
                                        value={opt.label || ""}
                                        onChange={(e) => onUpdateOption(opt.id, "label", e.target.value)}
                                        placeholder={tx("Description (ex. Cuisinex)")}
                                    />
                                    <input
                                        className="sub-inline-input sub-inline-input--num sub-price-option-price"
                                        type="number"
                                        min="0"
                                        step="10"
                                        value={opt.unitPrice}
                                        onChange={(e) => onUpdateOption(opt.id, "unitPrice", e.target.value)}
                                    />
                                    <span className="sub-price-option-total">= {formatCAD(optTotal)}</span>
                                    <button
                                        className="sub-remove-btn sub-remove-btn--option no-print"
                                        type="button"
                                        onClick={() => onRemoveOption(opt.id)}
                                        title={tx("Retirer cette option")}
                                        aria-label={tx("Retirer cette option")}
                                    >
                                        ×
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </td>
            </tr>
        )}
        </>
    );
});

// ─── Section block ───────────────────────────────────────────────────
const LineSection = memo(function LineSection({ sectionKey, label, lines, dispatch, language, computeOptionBillTotal, taxesIncluded, extraCategories, onAddCategory, onRemoveCategory }) {
    const tx = (label) => translateUiLabel(language, label);
    const [newCategoryDraft, setNewCategoryDraft] = useState("");
    const [dragFromId, setDragFromId] = useState(null);
    const [dragOverId, setDragOverId] = useState(null);
    const [dragOverPos, setDragOverPos] = useState(null);
    const [dragOverCategory, setDragOverCategory] = useState(null);

    const onUpdate = useCallback((section, id, field, value) => {
        dispatch({ type: "UPDATE_LINE", section, id, field, value });
    }, [dispatch]);

    const onRemove = useCallback((section, id) => {
        dispatch({ type: "REMOVE_LINE", section, id });
    }, [dispatch]);

    const handleLineDragStart = useCallback((id) => {
        setDragFromId(id);
    }, []);
    const handleLineDragOver = useCallback((id, e) => {
        e.preventDefault();
        try { e.dataTransfer.dropEffect = "move"; } catch (_) {}
        const rect = e.currentTarget.getBoundingClientRect();
        const pos = (e.clientY - rect.top) < rect.height / 2 ? "before" : "after";
        setDragOverId((prev) => (prev !== id ? id : prev));
        setDragOverPos((prev) => (prev !== pos ? pos : prev));
        setDragOverCategory(null);
    }, []);
    const handleLineDrop = useCallback((id) => {
        if (dragFromId && dragFromId !== id) {
            dispatch({ type: "REORDER_LINE", section: sectionKey, fromId: dragFromId, toId: id, position: dragOverPos || "before" });
        }
        setDragFromId(null);
        setDragOverId(null);
        setDragOverPos(null);
        setDragOverCategory(null);
    }, [dragFromId, dragOverPos, dispatch, sectionKey]);
    const handleLineDragEnd = useCallback(() => {
        setDragFromId(null);
        setDragOverId(null);
        setDragOverPos(null);
        setDragOverCategory(null);
    }, []);

    const handleCategoryDragOver = useCallback((catKey, e) => {
        if (!dragFromId) return;
        e.preventDefault();
        try { e.dataTransfer.dropEffect = "move"; } catch (_) {}
        setDragOverCategory(catKey);
        setDragOverId(null);
        setDragOverPos(null);
    }, [dragFromId]);
    const handleCategoryDrop = useCallback((catKey) => {
        if (dragFromId) {
            dispatch({ type: "REORDER_LINE_TO_CATEGORY", section: sectionKey, fromId: dragFromId, category: catKey });
        }
        setDragFromId(null);
        setDragOverId(null);
        setDragOverPos(null);
        setDragOverCategory(null);
    }, [dragFromId, dispatch, sectionKey]);

    // Group lines by category preserving array order. Keep an "" bucket for uncategorised.
    const grouped = useMemo(() => {
        const map = new Map();
        const order = [];
        const ensure = (key) => { if (!map.has(key)) { map.set(key, []); order.push(key); } return map.get(key); };
        ensure(""); // default uncategorised first
        lines.forEach((l) => ensure(String(l.category || "").trim()).push(l));
        (extraCategories || []).forEach((c) => ensure(String(c || "").trim()));
        return { map, order };
    }, [lines, extraCategories]);

    const submitNewCategory = () => {
        const cleaned = newCategoryDraft.trim();
        if (!cleaned) return;
        if (onAddCategory) onAddCategory(sectionKey, cleaned);
        setNewCategoryDraft("");
    };

    return (
        <tbody className="sub-section-body">
            <tr className="sub-section-header-row">
                <td colSpan={6} className="sub-section-label">{label}</td>
            </tr>
            {grouped.order.map((catKey) => {
                const rows = grouped.map.get(catKey) || [];
                const isDefault = catKey === "";
                if (isDefault && rows.length === 0) return null;
                const isCatDropTarget = dragOverCategory === catKey;
                return (
                    <Fragment key={catKey || "__default__"}>
                        {!isDefault && (
                            <tr
                                className={`sub-subsection-header-row${isCatDropTarget ? " sub-subsection-header-row--drop" : ""}`}
                                onDragOver={(e) => handleCategoryDragOver(catKey, e)}
                                onDrop={() => handleCategoryDrop(catKey)}
                            >
                                <td colSpan={6} className="sub-subsection-label">
                                    <div className="sub-subsection-label-inner">
                                        <span>{catKey}</span>
                                        {rows.length > 0 && (
                                            <span className="sub-subsection-count">
                                                {rows.length} {language === "en" ? (rows.length > 1 ? "lines" : "line") : (rows.length > 1 ? "postes" : "poste")}
                                            </span>
                                        )}
                                        {onRemoveCategory && rows.length === 0 && (
                                            <button
                                                type="button"
                                                className="sub-subsection-remove no-print"
                                                onClick={() => onRemoveCategory(sectionKey, catKey)}
                                                title={language === "en" ? "Remove empty category" : "Retirer cette catégorie vide"}
                                            >×</button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        )}
                        {rows.length === 0 ? (
                            <tr
                                className={`sub-empty-row${isCatDropTarget ? " sub-empty-row--drop" : ""}`}
                                onDragOver={(e) => handleCategoryDragOver(catKey, e)}
                                onDrop={() => handleCategoryDrop(catKey)}
                            >
                                <td colSpan={6} className="sub-empty-cell">{tx("Aucune ligne — cliquez + pour ajouter")}</td>
                            </tr>
                        ) : rows.map((line) => (
                            <LineRow
                                key={line.id}
                                line={line}
                                section={sectionKey}
                                onUpdate={onUpdate}
                                onRemove={onRemove}
                                dispatch={dispatch}
                                language={language}
                                computeOptionBillTotal={computeOptionBillTotal}
                                taxesIncluded={taxesIncluded}
                                onLineDragStart={handleLineDragStart}
                                onLineDragOver={handleLineDragOver}
                                onLineDrop={handleLineDrop}
                                onLineDragEnd={handleLineDragEnd}
                                dropIndicator={dragOverId === line.id ? dragOverPos : null}
                            />
                        ))}
                        <tr className="sub-add-row">
                            <td colSpan={6}>
                                <button
                                    className="sub-add-btn"
                                    type="button"
                                    onClick={() => dispatch({ type: "ADD_LINE", section: sectionKey, category: catKey })}
                                >
                                    + {tx("Ajouter une ligne")}{!isDefault ? ` (${catKey})` : ""}
                                </button>
                            </td>
                        </tr>
                    </Fragment>
                );
            })}
            <tr className="sub-add-category-row no-print">
                <td colSpan={6}>
                    <div className="sub-add-category-controls">
                        <input
                            type="text"
                            className="sub-add-category-input"
                            value={newCategoryDraft}
                            placeholder={language === "en" ? "New category (e.g. Plumbing, Electrical, Tiling)" : "Nouvelle catégorie (ex. Plomberie, Électricité, Céramique)"}
                            onChange={(e) => setNewCategoryDraft(e.target.value)}
                            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submitNewCategory(); } }}
                        />
                        <button
                            type="button"
                            className="sub-add-category-btn"
                            onClick={submitNewCategory}
                            disabled={!newCategoryDraft.trim()}
                        >
                            + {language === "en" ? "Add category" : "Ajouter une catégorie"}
                        </button>
                    </div>
                </td>
            </tr>
        </tbody>
    );
});

// ─── Main component ──────────────────────────────────────────────────
function SubmissionSection({ language, model }) {
    const tx = useCallback((label) => translateUiLabel(language, label), [language]);
    const activeEstimate = model?.activeEstimate || null;
    const contractorPricingRows = model?.contractorPricingRows || null;
    /* Plan brut exposé pour recalcul BOM frais à chaque conversion. */
    const submissionPlan = model?.plan || null;
    const companyProfile = model?.companyProfile || {};
    const activeProjectUser = model?.activeProjectUser || null;
    const targetRoomKind = model?.targetRoomKind || "kitchen";
    const currentProjectName = model?.currentProjectName || "";
    const beforePhotoDataUrl = model?.beforePhotoDataUrl || null;
    const afterPhotoDataUrl = model?.afterPhotoDataUrl || null;
    const activeMaterialBoard = model?.activeMaterialBoard || [];
    const activeTrackedMaterialProducts = model?.activeTrackedMaterialProducts || [];
    const hiddenMaterialCategoryKeys = model?.hiddenMaterialCategoryKeys || [];
    const onLogoUpload = model?.onLogoUpload || null;
    const submissionDraft = model?.submissionDraft || null;
    const onSubmissionDraftChange = model?.onSubmissionDraftChange || null;
    const apiBaseUrl = model?.apiBaseUrl || "";
    /* App can pass a ref so it can synchronously flush any pending debounced
       edits BEFORE serialising the project for save. Without this, the user
       might click Save during the 200 ms debounce window and lose the most
       recent edits to descriptif/notes/échéancier/photos. */
    const submissionDraftFlushRef = model?.submissionDraftFlushRef || null;

    const onSaveCompanyProfile = model?.onSaveCompanyProfile || null;
    const onStartBlankSubmission = model?.onStartBlankSubmission || null;
    /* When App signals an explicit "blank submission" intent (the user hit
       "Nouvelle soumission vierge"), bypass the localStorage scavenge that
       would otherwise rehydrate the previous project's draft and make the
       form look unchanged. The token is project-scoped so other projects
       still benefit from the safety net. */
    const blankSubmissionToken = String(model?.blankSubmissionToken || "");
    const isBlankSubmissionRequested = Boolean(blankSubmissionToken);

    /* localStorage safety net — auto-persists every edit so the user never
       loses options, notes, schedules or photos even if they don't click
       "Save Project". Keyed by the stable project RECORD ID (preferred)
       and falling back to the project name only if no id is available.
       Using the record id prevents cross-project bleed when two projects
       happen to share a default-ish name (e.g. "Sans titre"). */
    const localDraftKey = useMemo(() => {
        const projectKey = String(
            model?.currentProjectId
            || model?.currentProjectName
            || model?.projectName
            || "default"
        ).trim() || "default";
        const roomKey = String(model?.targetRoomKind || "all").trim() || "all";
        return `desiagn-submission-draft::${projectKey}::${roomKey}`;
    }, [model?.currentProjectId, model?.currentProjectName, model?.projectName, model?.targetRoomKind]);

    const localStoredDraft = useMemo(() => {
        // When the user explicitly asked for a blank submission, skip the
        // localStorage scavenge entirely — otherwise the richest draft
        // anywhere (e.g. the previous project's lines) silently rehydrates
        // and the "blank" submission isn't blank at all.
        if (isBlankSubmissionRequested) return null;
        try {
            // 1. Exact key match (project + room)
            const exactRaw = window.localStorage.getItem(localDraftKey);
            const exact = exactRaw ? JSON.parse(exactRaw) : null;
            const hasContent = (d) => Boolean(d && d.lines && (
                (Array.isArray(d.lines.labor) && d.lines.labor.length > 0)
                || (Array.isArray(d.lines.material) && d.lines.material.length > 0)
                || (Array.isArray(d.lines.misc) && d.lines.misc.length > 0)
            ));
            if (hasContent(exact)) return exact;

            /* 2. Fallback: scan submission drafts that match the SAME
               project prefix as the current project (only the room key
               drifted, e.g. "kitchen" vs "all"). Cross-project scavenge
               is intentionally DISABLED — pulling another project's
               draft into this project produces the "soumission affiche
               toujours un projet anterieur" bug. If the user has truly
               never saved anything for this project, we must return an
               empty draft so the form renders empty states. */
            const projectPrefix = localDraftKey.replace(/::[^:]*$/, "::");
            const candidates = [];
            for (let i = 0; i < window.localStorage.length; i++) {
                const k = window.localStorage.key(i);
                if (!k || !k.startsWith(projectPrefix)) continue;
                try {
                    const v = JSON.parse(window.localStorage.getItem(k));
                    if (!hasContent(v)) continue;
                    const score = (v.lines.labor?.length || 0)
                        + (v.lines.material?.length || 0)
                        + (v.lines.misc?.length || 0);
                    candidates.push({ key: k, draft: v, score });
                } catch (_) { /* skip */ }
            }
            if (candidates.length > 0) {
                candidates.sort((a, b) => b.score - a.score);
                // Prefer a candidate whose key contains the current room kind
                const room = String(model?.targetRoomKind || "").trim();
                const preferred = room ? candidates.find((c) => c.key.endsWith(`::${room}`)) : null;
                return (preferred || candidates[0]).draft;
            }
            return exact || null;
        } catch (_e) { return null; }
    }, [localDraftKey, model?.targetRoomKind, isBlankSubmissionRequested]);

    /* The "effective" draft used to seed React state on mount.
       — Prefer the App-level submissionDraft if it actually has content (lines).
       — Fall back to the localStorage backup whenever the saved version is
         empty/missing lines but the local backup has them. This protects
         against the case where a Supabase save persisted an empty/partial
         draft (e.g. during a transient state) and we'd otherwise wipe the
         user's last working state. */
    const draftHasContent = (d) => Boolean(
        d && d.lines && (
            (Array.isArray(d.lines.labor) && d.lines.labor.length > 0)
            || (Array.isArray(d.lines.material) && d.lines.material.length > 0)
            || (Array.isArray(d.lines.misc) && d.lines.misc.length > 0)
        )
    );
    const effectiveDraft = useMemo(() => {
        if (draftHasContent(submissionDraft)) return submissionDraft;
        if (draftHasContent(localStoredDraft)) return localStoredDraft;
        return submissionDraft || localStoredDraft || null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [submissionDraft, localStoredDraft]);

    // ── Header fields (init from saved draft, then fall back to defaults) ──
    const [quoteNumber, setQuoteNumber] = useState(() => effectiveDraft?.quoteNumber || generateQuoteNumber());
    const [dateIssued] = useState(() => effectiveDraft?.dateIssued || getTodayString());
    const [dateValid, setDateValid] = useState(() => effectiveDraft?.dateValid || getValidUntilString());

    const [contractorName, setContractorName] = useState(() => effectiveDraft?.contractorName ?? companyProfile?.legalName ?? "");
    const [contractorAddress, setContractorAddress] = useState(() => effectiveDraft?.contractorAddress ?? companyProfile?.address ?? "");
    const [contractorPhone, setContractorPhone] = useState(() => effectiveDraft?.contractorPhone ?? companyProfile?.phone ?? "");
    const [contractorEmail, setContractorEmail] = useState(() => effectiveDraft?.contractorEmail ?? companyProfile?.email ?? "");
    const [contractorRbq, setContractorRbq] = useState(() => effectiveDraft?.contractorRbq ?? companyProfile?.rbq ?? "");
    const [showRbq, setShowRbq] = useState(() => effectiveDraft?.showRbq ?? true);
    const [contractorReviewUrl, setContractorReviewUrl] = useState(() => effectiveDraft?.contractorReviewUrl ?? companyProfile?.reviewUrl ?? "");
    // Sync with companyProfile.reviewUrl when it loads later (saved profile arrives async from localStorage)
    const prevProfileReviewUrlRef = useRef(companyProfile?.reviewUrl || "");
    if (prevProfileReviewUrlRef.current !== (companyProfile?.reviewUrl || "")) {
        prevProfileReviewUrlRef.current = companyProfile?.reviewUrl || "";
        if (!contractorReviewUrl && companyProfile?.reviewUrl) {
            setContractorReviewUrl(companyProfile.reviewUrl);
        }
    }
    const logoInputRef = useRef(null);
    const handleLogoFile = useCallback((e) => {
        const file = e.target.files?.[0];
        if (!file || !onLogoUpload) return;
        onLogoUpload(file);
        e.target.value = "";
    }, [onLogoUpload]);

    const [clientName, setClientName] = useState(() => effectiveDraft?.clientName ?? activeProjectUser?.displayName ?? "");
    const [clientAddress, setClientAddress] = useState(() => effectiveDraft?.clientAddress ?? "");
    const [clientPhone, setClientPhone] = useState(() => effectiveDraft?.clientPhone ?? activeProjectUser?.phone ?? "");
    const [clientEmail, setClientEmail] = useState(() => effectiveDraft?.clientEmail ?? activeProjectUser?.email ?? "");
    const [selectedClientId, setSelectedClientId] = useState(() => effectiveDraft?.selectedClientId ?? "");
    const [clientDirectory, setClientDirectory] = useState(() => loadClientDirectory());
    const [clientFeedback, setClientFeedback] = useState("");
    const [contractorFeedback, setContractorFeedback] = useState("");

    const handleSelectSavedClient = useCallback((id) => {
        setSelectedClientId(id);
        if (!id) return;
        const match = clientDirectory.find((entry) => entry.id === id);
        if (!match) return;
        setClientName(match.name);
        setClientAddress(match.address);
        setClientPhone(match.phone);
        setClientEmail(match.email);
    }, [clientDirectory]);

    const handleSaveCurrentClient = useCallback(() => {
        const name = String(clientName || "").trim();
        if (!name) {
            setClientFeedback(language === "en" ? "Client name required." : "Nom du client requis.");
            return;
        }
        const next = upsertClientInDirectory(clientDirectory, {
            id: selectedClientId,
            name,
            address: clientAddress,
            phone: clientPhone,
            email: clientEmail
        });
        persistClientDirectory(next);
        setClientDirectory(next);
        const saved = next.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
        if (saved) setSelectedClientId(saved.id);
        setClientFeedback(language === "en" ? "Client saved." : "Client enregistré.");
        setTimeout(() => setClientFeedback(""), 2400);
    }, [clientName, clientAddress, clientPhone, clientEmail, clientDirectory, selectedClientId, language]);

    const handleDeleteSavedClient = useCallback(() => {
        if (!selectedClientId) return;
        const next = clientDirectory.filter((entry) => entry.id !== selectedClientId);
        persistClientDirectory(next);
        setClientDirectory(next);
        setSelectedClientId("");
        setClientFeedback(language === "en" ? "Client removed." : "Client supprimé.");
        setTimeout(() => setClientFeedback(""), 2400);
    }, [selectedClientId, clientDirectory, language]);

    const handleSaveContractorDefaults = useCallback(() => {
        if (typeof onSaveCompanyProfile !== "function") return;
        onSaveCompanyProfile({
            legalName: contractorName,
            address: contractorAddress,
            phone: contractorPhone,
            email: contractorEmail,
            rbq: contractorRbq,
            reviewUrl: contractorReviewUrl
        });
        setContractorFeedback(language === "en" ? "Saved as default." : "Coordonnées enregistrées.");
        setTimeout(() => setContractorFeedback(""), 2400);
    }, [contractorName, contractorAddress, contractorPhone, contractorEmail, contractorRbq, contractorReviewUrl, onSaveCompanyProfile, language]);

    /* Auto-save the Google review URL whenever it changes (debounced 800ms)
       so the user never has to click "Save as default" — typing the link in
       the field is enough. Only fires when the URL actually differs from the
       saved profile to avoid loops. */
    const reviewUrlSaveTimerRef = useRef(null);
    useEffect(() => {
        if (typeof onSaveCompanyProfile !== "function") return;
        const trimmed = String(contractorReviewUrl || "").trim();
        const saved = String(companyProfile?.reviewUrl || "").trim();
        if (trimmed === saved) return;
        clearTimeout(reviewUrlSaveTimerRef.current);
        reviewUrlSaveTimerRef.current = setTimeout(() => {
            onSaveCompanyProfile({ reviewUrl: trimmed });
        }, 800);
        return () => clearTimeout(reviewUrlSaveTimerRef.current);
    }, [contractorReviewUrl, companyProfile?.reviewUrl, onSaveCompanyProfile]);

    const [projectDescription, setProjectDescription] = useState(() =>
        effectiveDraft?.projectDescription ??
        (currentProjectName || (targetRoomKind ? `Rénovation ${targetRoomKind}` : "Rénovation résidentielle"))
    );
    const [projectAddress, setProjectAddress] = useState(() => effectiveDraft?.projectAddress ?? "");
    const [notes, setNotes] = useState(() => effectiveDraft?.notes ?? "Paiement en 3 versements : 30% à la signature, 40% en cours de travaux, 30% à la livraison.\nGarantie main-d'œuvre : 1 an.");
    const [workDescription, setWorkDescription] = useState(() => effectiveDraft?.workDescription ?? "");
    const [workSchedule, setWorkSchedule] = useState(() => effectiveDraft?.workSchedule ?? "");
    const [workDuration, setWorkDuration] = useState(() => effectiveDraft?.workDuration ?? "");
    const [taxesIncluded, setTaxesIncluded] = useState(() => effectiveDraft?.taxesIncluded ?? true);

    // Empty (draft) categories per section. Persisted so they survive a reload
    // even before any line uses them.
    const [extraCategories, setExtraCategories] = useState(() => {
        const src = effectiveDraft?.lineCategoriesBySection;
        const safe = (k) => Array.isArray(src?.[k]) ? src[k].map((c) => String(c || "").trim()).filter(Boolean) : [];
        return { labor: safe("labor"), material: safe("material"), misc: safe("misc") };
    });
    const addLineCategory = useCallback((section, name) => {
        const cleaned = String(name || "").trim();
        if (!cleaned) return;
        setExtraCategories((prev) => {
            const list = prev[section] || [];
            if (list.includes(cleaned)) return prev;
            return { ...prev, [section]: [...list, cleaned] };
        });
    }, []);
    const removeLineCategory = useCallback((section, name) => {
        const cleaned = String(name || "").trim();
        if (!cleaned) return;
        setExtraCategories((prev) => ({ ...prev, [section]: (prev[section] || []).filter((c) => c !== cleaned) }));
    }, []);

    // ── Photo state ───────────────────────────────────────────────
    const [beforePhoto, setBeforePhoto] = useState(() => effectiveDraft?.beforePhoto ?? beforePhotoDataUrl);
    const [beforePhoto2, setBeforePhoto2] = useState(() => effectiveDraft?.beforePhoto2 ?? null);
    const [afterPhoto, setAfterPhoto] = useState(() => effectiveDraft?.afterPhoto ?? afterPhotoDataUrl);
    const [afterPhoto2, setAfterPhoto2] = useState(() => effectiveDraft?.afterPhoto2 ?? null);
    const [planPhoto1, setPlanPhoto1] = useState(() => effectiveDraft?.planPhoto1 ?? null);
    const [planPhoto2, setPlanPhoto2] = useState(() => effectiveDraft?.planPhoto2 ?? null);
    const [planPhoto3, setPlanPhoto3] = useState(() => effectiveDraft?.planPhoto3 ?? null);
    const prevBeforeRef = useRef(beforePhotoDataUrl);
    const prevAfterRef = useRef(afterPhotoDataUrl);
    if (prevBeforeRef.current !== beforePhotoDataUrl) { prevBeforeRef.current = beforePhotoDataUrl; setBeforePhoto(beforePhotoDataUrl); }
    if (prevAfterRef.current !== afterPhotoDataUrl) { prevAfterRef.current = afterPhotoDataUrl; setAfterPhoto(afterPhotoDataUrl); }

    // ── Line items state ──────────────────────────────────────────
    const initialLines = useMemo(() => {
        if (effectiveDraft?.lines) return effectiveDraft.lines;
        return buildInitialLines(activeEstimate, contractorPricingRows, activeTrackedMaterialProducts, hiddenMaterialCategoryKeys, activeMaterialBoard);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const [lines, dispatch] = useReducer(linesReducer, initialLines);

    // Reset lines when estimate/pricing/tracked materials change (but only if no saved draft)
    const prevEstimateRef = useRef(activeEstimate);
    const prevPricingRowsRef = useRef(contractorPricingRows);
    const prevTrackedRef = useRef(activeTrackedMaterialProducts);
    const prevHiddenRef = useRef(hiddenMaterialCategoryKeys);
    const prevBoardRef = useRef(activeMaterialBoard);
    if (
        !effectiveDraft?.lines &&
        (
            prevEstimateRef.current !== activeEstimate ||
            prevPricingRowsRef.current !== contractorPricingRows ||
            prevTrackedRef.current !== activeTrackedMaterialProducts ||
            prevHiddenRef.current !== hiddenMaterialCategoryKeys ||
            prevBoardRef.current !== activeMaterialBoard
        )
    ) {
        prevEstimateRef.current = activeEstimate;
        prevPricingRowsRef.current = contractorPricingRows;
        prevTrackedRef.current = activeTrackedMaterialProducts;
        prevHiddenRef.current = hiddenMaterialCategoryKeys;
        prevBoardRef.current = activeMaterialBoard;
        dispatch({ type: "RESET", payload: buildInitialLines(activeEstimate, contractorPricingRows, activeTrackedMaterialProducts, hiddenMaterialCategoryKeys, activeMaterialBoard) });
    }

    // ── Material rows ─────────────────────────────────────────────
    const baseMaterialRows = useMemo(
        () => buildMaterialRows(activeMaterialBoard, activeTrackedMaterialProducts, hiddenMaterialCategoryKeys),
        [activeMaterialBoard, activeTrackedMaterialProducts, hiddenMaterialCategoryKeys]
    );
    const [showMaterials, setShowMaterials] = useState(() => effectiveDraft?.showMaterials ?? true);
    const [showPhotos, setShowPhotos] = useState(() => effectiveDraft?.showPhotos ?? true);
    const [showDetailedPrices, setShowDetailedPrices] = useState(() => effectiveDraft?.showDetailedPrices ?? true);
    const [hidePrices, setHidePrices] = useState(() => effectiveDraft?.hidePrices ?? false);

    // ── Share link + QR code (e.g. Dropbox / Drive / YouTube) ─────
    const [shareLinkUrl, setShareLinkUrl] = useState(() => effectiveDraft?.shareLinkUrl ?? "");
    const [shareLinkLabel, setShareLinkLabel] = useState(() => effectiveDraft?.shareLinkLabel ?? "");
    const [showShareQr, setShowShareQr] = useState(() => effectiveDraft?.showShareQr ?? true);

    // ── Material trade groups (custom trade headers, e.g. Plomberie / Électricité) ───
    const [materialTradeAssignments, setMaterialTradeAssignments] = useState(
        () => (effectiveDraft?.materialTradeAssignments && typeof effectiveDraft.materialTradeAssignments === "object")
            ? { ...effectiveDraft.materialTradeAssignments }
            : {}
    );
    const [materialTradeOrder, setMaterialTradeOrder] = useState(
        () => Array.isArray(effectiveDraft?.materialTradeOrder) ? [...effectiveDraft.materialTradeOrder] : []
    );
    const [customMaterialItems, setCustomMaterialItems] = useState(
        () => Array.isArray(effectiveDraft?.customMaterialItems) ? [...effectiveDraft.customMaterialItems] : []
    );
    const [removedMaterialRowIds, setRemovedMaterialRowIds] = useState(
        () => Array.isArray(effectiveDraft?.removedMaterialRowIds) ? [...effectiveDraft.removedMaterialRowIds] : []
    );
    const [materialImageOverrides, setMaterialImageOverrides] = useState(
        () => (effectiveDraft?.materialImageOverrides && typeof effectiveDraft.materialImageOverrides === "object")
            ? { ...effectiveDraft.materialImageOverrides }
            : {}
    );
    const [newCategoryDraft, setNewCategoryDraft] = useState("");
    const removedMaterialRowSet = useMemo(() => new Set(removedMaterialRowIds), [removedMaterialRowIds]);
    const removeMaterialRow = useCallback((rowId) => {
        const cleaned = String(rowId || "").trim();
        if (!cleaned) return;
        if (cleaned.startsWith("custom-")) {
            setCustomMaterialItems((prev) => prev.filter((item) => item.id !== cleaned));
        } else {
            setRemovedMaterialRowIds((prev) => prev.includes(cleaned) ? prev : [...prev, cleaned]);
        }
        setMaterialTradeAssignments((prev) => {
            if (!(cleaned in prev)) return prev;
            const next = { ...prev };
            delete next[cleaned];
            return next;
        });
    }, []);
    const addCustomMaterialItem = useCallback((tradeLabel = "") => {
        const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const newItem = { id, category: "", description: "", price: 0, merchantUrl: "", imageUrl: "" };
        setCustomMaterialItems((prev) => [...prev, newItem]);
        const cleanedTrade = String(tradeLabel || "").trim();
        if (cleanedTrade) {
            setMaterialTradeAssignments((prev) => ({ ...prev, [id]: cleanedTrade }));
            setMaterialTradeOrder((prev) => prev.includes(cleanedTrade) ? prev : [...prev, cleanedTrade]);
        }
    }, []);
    const updateCustomMaterialItem = useCallback((id, field, value) => {
        setCustomMaterialItems((prev) => prev.map((item) => item.id === id
            ? { ...item, [field]: field === "price" ? (Number(value) || 0) : value }
            : item));
    }, []);
    const setMaterialPhotoFromFile = useCallback((rowId, file, isCustom) => {
        if (!file || !rowId) return;
        const reader = new FileReader();
        reader.onload = () => {
            const dataUrl = String(reader.result || "");
            if (!dataUrl) return;
            if (isCustom) {
                setCustomMaterialItems((prev) => prev.map((item) => item.id === rowId ? { ...item, imageUrl: dataUrl } : item));
            } else {
                setMaterialImageOverrides((prev) => ({ ...prev, [rowId]: dataUrl }));
            }
        };
        reader.readAsDataURL(file);
    }, []);
    const clearMaterialPhoto = useCallback((rowId, isCustom) => {
        if (!rowId) return;
        if (isCustom) {
            setCustomMaterialItems((prev) => prev.map((item) => item.id === rowId ? { ...item, imageUrl: "" } : item));
        } else {
            setMaterialImageOverrides((prev) => {
                const next = { ...prev };
                delete next[rowId];
                return next;
            });
        }
    }, []);
    const addCategoryFromDraft = useCallback(() => {
        const cleaned = String(newCategoryDraft || "").trim();
        if (!cleaned) return;
        setMaterialTradeOrder((prev) => prev.includes(cleaned) ? prev : [...prev, cleaned]);
        setNewCategoryDraft("");
    }, [newCategoryDraft]);
    const removeMaterialTrade = useCallback((tradeName) => {
        const cleaned = String(tradeName || "").trim();
        if (!cleaned) return;
        setMaterialTradeOrder((prev) => prev.filter((t) => t !== cleaned));
        setMaterialTradeAssignments((prev) => {
            const next = {};
            for (const [k, v] of Object.entries(prev)) {
                if (v !== cleaned) next[k] = v;
            }
            return next;
        });
    }, []);

    /* Dedup + price filter:
       — group rows by normalized category|description
       — keep one "winner" per group: priority = (price > 0) > (has imageUrl) > (most info)
       — borrow imageUrl from any duplicate that has one if the winner doesn't
       — drop any row (after dedup) that has no price > 0
       — apply by removing base rows (via removedMaterialRowIds) and editing/removing customs
       — also dedup the material lines (keep the one with the highest unitPrice). */
    const cleanDuplicateMaterials = useCallback(() => {
        const norm = (s) => String(s || "")
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .toLowerCase().replace(/\s+/g, " ").trim();

        // Build current view = base (visible) + customs
        const baseVisible = baseMaterialRows
            .filter((row) => !removedMaterialRowSet.has(row.id))
            .map((row) => ({
                ...row,
                imageUrl: materialImageOverrides[row.id] || row.imageUrl,
                _origin: "base"
            }));
        const customs = customMaterialItems.map((item) => ({
            id: item.id,
            category: item.category || "",
            description: item.description || "",
            imageUrl: item.imageUrl || "",
            merchantUrl: item.merchantUrl || "",
            price: Number(item.price) || 0,
            _origin: "custom"
        }));
        const all = [...baseVisible, ...customs];

        // Group
        const groups = new Map();
        for (const row of all) {
            const key = `${norm(row.category)}||${norm(row.description)}`;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(row);
        }

        const newRemoved = new Set(removedMaterialRowIds);
        const newCustoms = [...customMaterialItems];
        const newOverrides = { ...materialImageOverrides };

        const removeRow = (row) => {
            if (row._origin === "base") {
                newRemoved.add(row.id);
            } else {
                const idx = newCustoms.findIndex((c) => c.id === row.id);
                if (idx >= 0) newCustoms.splice(idx, 1);
            }
        };

        let removedCount = 0;
        for (const rows of groups.values()) {
            // Pick winner: highest price, then has imageUrl, then base over custom
            const sorted = [...rows].sort((a, b) => {
                const pa = Number(a.price) || 0;
                const pb = Number(b.price) || 0;
                if (pb !== pa) return pb - pa;
                const ia = a.imageUrl ? 1 : 0;
                const ib = b.imageUrl ? 1 : 0;
                if (ib !== ia) return ib - ia;
                return (a._origin === "base" ? -1 : 1) - (b._origin === "base" ? -1 : 1);
            });
            const winner = sorted[0];
            const losers = sorted.slice(1);

            // Borrow imageUrl from a loser if winner has none
            let winnerImage = winner.imageUrl;
            if (!winnerImage) {
                const donor = losers.find((l) => l.imageUrl);
                if (donor) winnerImage = donor.imageUrl;
            }
            if (winnerImage && winnerImage !== winner.imageUrl) {
                if (winner._origin === "custom") {
                    const idx = newCustoms.findIndex((c) => c.id === winner.id);
                    if (idx >= 0) newCustoms[idx] = { ...newCustoms[idx], imageUrl: winnerImage };
                } else {
                    newOverrides[winner.id] = winnerImage;
                }
            }

            // Drop the losers
            for (const l of losers) { removeRow(l); removedCount += 1; }

            // Drop the winner if it has no price
            const winnerPrice = Number(winner.price) || 0;
            if (winnerPrice <= 0) { removeRow(winner); removedCount += 1; }
        }

        // Apply state updates
        setRemovedMaterialRowIds(Array.from(newRemoved));
        setCustomMaterialItems(newCustoms);
        setMaterialImageOverrides(newOverrides);

        // Also dedup material lines (keep highest unitPrice per category|description, drop zero-price)
        dispatch({ type: "DEDUP_MATERIAL_LINES" });

        const msg = language === "en"
            ? `Cleanup done: ${removedCount} duplicate or empty entr${removedCount === 1 ? "y" : "ies"} removed.`
            : `Nettoyage terminé : ${removedCount} doublon${removedCount > 1 ? "s" : ""} ou ligne${removedCount > 1 ? "s" : ""} sans prix retiré${removedCount > 1 ? "s" : ""}.`;
        try { window.alert(msg); } catch (_) {}
    }, [baseMaterialRows, removedMaterialRowSet, customMaterialItems, materialImageOverrides, removedMaterialRowIds, dispatch, language]);

    /* ─── Convertir depuis l'estimé ──────────────────────────────
     * Recopie EXACTEMENT, ligne par ligne, toutes les entrées de
     * l'estimé courant (categoryBudgetItems) dans la soumission.
     * On préfère l'exactAmount déjà saisi dans contractorPricingRows,
     * sinon le mid de la fourchette de l'estimé. L'utilisateur peut
     * ensuite éditer chaque prix manuellement dans la soumission. */
    const convertFromEstimate = useCallback(() => {
        const categoryItems = Array.isArray(activeEstimate?.categoryBudgetItems)
            ? activeEstimate.categoryBudgetItems
            : [];
        const pricingByLabel = new Map();
        (Array.isArray(contractorPricingRows) ? contractorPricingRows : []).forEach((row) => {
            const key = String(row?.label || "").trim().toLowerCase();
            if (key) pricingByLabel.set(key, row);
        });

        const midOf = (low, high) => {
            const l = Number(low) || 0;
            const h = Number(high) || 0;
            if (l === 0 && h === 0) return 0;
            return Math.round((l + h) / 2);
        };

        const sections = { labor: [], material: [], misc: [] };
        let laborIdx = 0;
        let matIdx = 0;
        let miscIdx = 0;

        /* ─── Matériaux : source de vérité = BOM du plan ──────────────
         * Le user veut que la liste de matériaux du plan (Métré) soit
         * copiée TELLE QUELLE dans la soumission — chaque article avec
         * sa quantité exacte, son unité réelle, sa catégorie BOM.
         * À CHAQUE clic on RECALCULE le BOM à partir du plan courant
         * (computeBomFromPlan) pour refléter toutes les modifications
         * récentes : aucun cache, aucun snapshot périmé. */
        let bomMaterials = [];
        if (submissionPlan) {
            try {
                const freshBom = computeBomFromPlan(submissionPlan, language);
                if (freshBom && Array.isArray(freshBom.materials)) {
                    bomMaterials = freshBom.materials;
                }
            } catch (err) {
                console.warn("[Submission] computeBomFromPlan failed, falling back to snapshot:", err);
            }
        }
        if (bomMaterials.length === 0 && Array.isArray(activeEstimate?.bomResult?.materials)) {
            bomMaterials = activeEstimate.bomResult.materials;
        }
        const rowsWithBom = [...categoryItems, ...(Array.isArray(contractorPricingRows) ? contractorPricingRows : [])]
            .filter((r) => r && String(r.categoryType || "").toLowerCase() === "materials" && r.bomQty && r.bomUnit);
        if (bomMaterials.length > 0) {
            const matLines = buildMaterialLinesFromBom(bomMaterials, pricingByLabel);
            matLines.forEach((line) => {
                sections.material.push({ ...line, id: `mat-${matIdx++}` });
            });
        } else if (rowsWithBom.length > 0) {
            // Déduplique par label (categoryItems + contractorPricingRows
            // peuvent contenir le même item)
            const seen = new Set();
            rowsWithBom.forEach((r) => {
                const key = String(r.bomName || r.label || "").trim().toLowerCase();
                if (!key || seen.has(key)) return;
                seen.add(key);
                const exact = Number(r.exactAmount) || 0;
                const qty = Number(r.bomQty) || 0;
                const unitFromExact = exact > 0 && qty > 0 ? exact / qty : 0;
                const unitMid = (Number(r.bomUnitPriceLow || 0) + Number(r.bomUnitPriceHigh || 0)) / 2;
                const unitPrice = unitFromExact > 0 ? unitFromExact : unitMid;
                const priceRangeNote = (r.bomUnitPriceLow > 0 || r.bomUnitPriceHigh > 0)
                    ? `${Number(r.bomUnitPriceLow).toFixed(2)}-${Number(r.bomUnitPriceHigh).toFixed(2)} $/${r.bomUnit}`
                    : "";
                const sourcesNote = Array.isArray(r.bomSources) && r.bomSources.length
                    ? "Pièces : " + r.bomSources.map((s) => `P${s.room}:${typeof s.qty === "number" ? s.qty.toFixed(1) : s.qty}`).join(", ")
                    : "";
                sections.material.push({
                    id: `mat-${matIdx++}`,
                    description: r.labelOverride || r.bomName || r.label || "—",
                    qty: Math.round(qty * 100) / 100,
                    unit: r.bomUnit,
                    unitPrice: Math.round(unitPrice * 100) / 100,
                    note: [priceRangeNote, sourcesNote].filter(Boolean).join(" • "),
                    category: r.bomCategory || ""
                });
            });
        }
        const bomMaterialsAvailable = bomMaterials.length > 0 || rowsWithBom.length > 0;

        /* ─── Main-d'œuvre + frais d'entreprise : depuis categoryBudgetItems ── */
        const sourceRows = categoryItems.length > 0
            ? categoryItems
            : (Array.isArray(contractorPricingRows) ? contractorPricingRows : []);

        sourceRows.forEach((item) => {
            const labelKey = String(item?.label || "").trim().toLowerCase();
            const pricing = pricingByLabel.get(labelKey);
            const exact = Number(pricing?.exactAmount) || 0;
            const fallback = midOf(item?.low, item?.high);
            const unitPrice = exact > 0 ? exact : fallback;
            const description = String(pricing?.labelOverride || item?.label || "—").trim() || "—";
            const note = String(pricing?.noteOverride || item?.note || "").trim();
            const type = String(item?.categoryType || "labor").toLowerCase();

            if (type === "materials") {
                /* Skip — déjà couvert par le BOM ci-dessus si dispo. Sinon
                 * fallback : agrégat catégorie en forfait. */
                if (bomMaterialsAvailable) return;
                sections.material.push({
                    id: `mat-${matIdx++}`,
                    description,
                    qty: 1,
                    unit: "forfait",
                    unitPrice,
                    note,
                    category: inferMaterialCategory(description)
                });
            } else if (type === "business") {
                sections.misc.push({
                    id: `biz-${miscIdx++}`,
                    description: description || "Ajustement",
                    qty: 1,
                    unit: "forfait",
                    unitPrice,
                    note,
                    category: ""
                });
            } else {
                sections.labor.push({
                    id: `labor-${laborIdx++}`,
                    description,
                    qty: 1,
                    unit: "forfait",
                    unitPrice,
                    note,
                    category: inferMaterialCategory(description)
                });
            }
        });

        if (sections.labor.length === 0 && sections.material.length === 0 && sections.misc.length === 0) {
            try {
                window.alert(language === "en"
                    ? "No estimate lines to convert. Generate the estimate first."
                    : "Aucune ligne d'estimé à convertir. Générez d'abord l'estimé.");
            } catch (_) {}
            return;
        }

        const confirmMsg = language === "en"
            ? `Replace the submission with ${sections.labor.length + sections.material.length + sections.misc.length} line${sections.labor.length + sections.material.length + sections.misc.length > 1 ? "s" : ""} from the estimate? Current submission lines will be overwritten.`
            : `Remplacer la soumission avec ${sections.labor.length + sections.material.length + sections.misc.length} ligne${sections.labor.length + sections.material.length + sections.misc.length > 1 ? "s" : ""} de l'estimé ? Les lignes actuelles de la soumission seront écrasées.`;
        if (!window.confirm(confirmMsg)) return;

        /* Trier les matériaux selon l'ordre BOM (mêmes catégories que le
         * Métré du plan), et la main-d'œuvre selon les catégories
         * inférées (MATERIAL_CATEGORY_RULES). */
        const canonicalLaborOrder = MATERIAL_CATEGORY_RULES.map((r) => r.cat);
        const orderIndexFor = (list) => (cat) => {
            const i = list.indexOf(cat);
            return i === -1 ? list.length + (cat ? 0 : 1) : i;
        };
        const matOrderIdx = orderIndexFor(BOM_CATEGORIES);
        const laborOrderIdx = orderIndexFor(canonicalLaborOrder);
        sections.material.sort((a, b) => {
            const da = matOrderIdx(a.category || "");
            const db = matOrderIdx(b.category || "");
            return da - db;
        });
        sections.labor.sort((a, b) => {
            const da = laborOrderIdx(a.category || "");
            const db = laborOrderIdx(b.category || "");
            return da - db;
        });
        const materialCatsSeen = [];
        sections.material.forEach((line) => {
            const c = String(line.category || "").trim();
            if (c && !materialCatsSeen.includes(c)) materialCatsSeen.push(c);
        });
        if (materialCatsSeen.length > 0) {
            setMaterialTradeOrder((prev) => {
                const merged = [...materialCatsSeen];
                (prev || []).forEach((c) => { if (!merged.includes(c)) merged.push(c); });
                return merged;
            });
        }

        dispatch({
            type: "RESET",
            payload: {
                labor: sections.labor,
                material: mergeTrackedMaterialLines(sections.material, activeTrackedMaterialProducts, hiddenMaterialCategoryKeys, activeMaterialBoard),
                misc: sections.misc
            }
        });

        try {
            window.alert(language === "en"
                ? `Submission updated: ${sections.labor.length} labour, ${sections.material.length} material, ${sections.misc.length} other line(s) copied from estimate.`
                : `Soumission mise à jour : ${sections.labor.length} main-d'œuvre, ${sections.material.length} matériaux, ${sections.misc.length} autre(s) ligne(s) copiées depuis l'estimé.`);
        } catch (_) {}
    }, [activeEstimate, contractorPricingRows, activeTrackedMaterialProducts, hiddenMaterialCategoryKeys, activeMaterialBoard, dispatch, language, submissionPlan]);

    const setMaterialTradeFor = useCallback((rowKey, tradeName) => {
        const cleanedKey = String(rowKey || "").trim();
        if (!cleanedKey) return;
        const cleanedTrade = String(tradeName || "").trim();
        setMaterialTradeAssignments((prev) => {
            const next = { ...prev };
            if (cleanedTrade) next[cleanedKey] = cleanedTrade;
            else delete next[cleanedKey];
            return next;
        });
        if (cleanedTrade) {
            setMaterialTradeOrder((prev) => prev.includes(cleanedTrade) ? prev : [...prev, cleanedTrade]);
        }
    }, []);

    // ── Material library (per-user) ──────────────────────────────
    const libraryUserId = String(companyProfile?.email || "").trim() || "anon";
    const [showLibrary, setShowLibrary] = useState(false);
    // Auto-save custom items to the library on debounce, so the user builds up
    // a personal catalogue without thinking about it.
    const librarySaveTimer = useRef(null);
    useEffect(() => {
        if (!Array.isArray(customMaterialItems) || customMaterialItems.length === 0) return;
        clearTimeout(librarySaveTimer.current);
        librarySaveTimer.current = setTimeout(() => {
            customMaterialItems.forEach((item) => {
                if ((item.description || "").trim() || (item.category || "").trim()) {
                    upsertMaterial(libraryUserId, item);
                }
            });
        }, 1500);
        return () => clearTimeout(librarySaveTimer.current);
    }, [customMaterialItems, libraryUserId]);

    // Also auto-save board material rows (from the planche), so the user's
    // selected materials are catalogued too.
    const baseSaveTimer = useRef(null);
    useEffect(() => {
        if (!Array.isArray(baseMaterialRows) || baseMaterialRows.length === 0) return;
        clearTimeout(baseSaveTimer.current);
        baseSaveTimer.current = setTimeout(() => {
            baseMaterialRows.forEach((row) => {
                if (removedMaterialRowSet.has(row.id)) return;
                upsertMaterial(libraryUserId, {
                    category: row.category,
                    description: row.description,
                    price: row.price,
                    merchantUrl: row.merchantUrl,
                    imageUrl: materialImageOverrides[row.id] || row.imageUrl,
                });
            });
        }, 2500);
        return () => clearTimeout(baseSaveTimer.current);
    }, [baseMaterialRows, removedMaterialRowSet, materialImageOverrides, libraryUserId]);

    const handlePickFromLibrary = useCallback((item) => {
        // 1. Add a card to "Matériaux sélectionnés"
        const newId = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const newItem = {
            id: newId,
            category: item.category || "",
            description: item.description || "",
            price: Number(item.price) || 0,
            merchantUrl: item.merchantUrl || "",
            imageUrl: item.imageUrl || "",
        };
        setCustomMaterialItems((prev) => [...prev, newItem]);
        const trade = String(item.category || "").trim();
        if (trade) {
            setMaterialTradeAssignments((prev) => ({ ...prev, [newId]: trade }));
            setMaterialTradeOrder((prev) => prev.includes(trade) ? prev : [...prev, trade]);
        }
        // 2. Add a matching line in the Materials section so it shows up in poste-par-poste
        dispatch({ type: "ADD_LINE_FULL", section: "material", line: {
            id: `material-lib-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            description: item.description || item.category || "Matériau",
            qty: 1,
            unit: "forfait",
            unitPrice: Number(item.price) || 0,
            note: "",
            category: trade,
        }});
        // Ensure the trade exists as a line-section category too
        if (trade) addLineCategory("material", trade);
    }, [dispatch, addLineCategory]);

    const materialRows = useMemo(() => {
        const visible = baseMaterialRows
            .filter((row) => !removedMaterialRowSet.has(row.id))
            .map((row) => materialImageOverrides[row.id]
                ? { ...row, imageUrl: materialImageOverrides[row.id] }
                : row);
        const customs = customMaterialItems.map((item) => ({
            id: item.id,
            category: item.category || "",
            description: item.description || "",
            imageUrl: item.imageUrl || "",
            merchantUrl: item.merchantUrl || "",
            price: Number(item.price) || 0,
            isCustom: true
        }));
        return [...visible, ...customs];
    }, [baseMaterialRows, removedMaterialRowSet, customMaterialItems, materialImageOverrides]);

    // ── Theme customization ──────────────────────────────────────
    const [headerStyle, setHeaderStyle] = useState(() => effectiveDraft?.headerStyle ?? "diagonal");
    const [primaryColor, setPrimaryColor] = useState(() => effectiveDraft?.primaryColor ?? "#c8960c");
    const [accentColor, setAccentColor] = useState(() => effectiveDraft?.accentColor ?? "#1f2937");
    const [docTextColor, setDocTextColor] = useState(() => effectiveDraft?.docTextColor ?? "#374151");
    const [showThemePanel, setShowThemePanel] = useState(false);
    const [isAideOpen, setIsAideOpen] = useState(false);
    const [showRecoverPanel, setShowRecoverPanel] = useState(false);
    const [recoverableDrafts, setRecoverableDrafts] = useState([]);

    // ── Wow / vendeur additions (cover page, banner stats, payment plan,
    //    timeline Gantt, market comparison, savings callout, pitch intro) ──
    const [pitchOverride, setPitchOverride] = useState(() => effectiveDraft?.pitchOverride ?? "");
    const [valueGuarantee, setValueGuarantee] = useState(() => effectiveDraft?.valueGuarantee ?? (language === "en" ? "1 year" : "1 an"));
    const [showCoverPage, setShowCoverPage] = useState(() => effectiveDraft?.showCoverPage ?? true);
    const [coverPhotoOverride, setCoverPhotoOverride] = useState(() => effectiveDraft?.coverPhotoOverride ?? "");
    const coverInputRef = useRef(null);
    const handleCoverPhotoFile = useCallback(async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        try {
            const compressed = await compressPhotoDataUrl(file);
            if (compressed) setCoverPhotoOverride(compressed);
        } catch (_err) {
            const reader = new FileReader();
            reader.onload = (ev) => setCoverPhotoOverride(ev.target.result);
            reader.readAsDataURL(file);
        }
    }, []);
    const [showValueBanner, setShowValueBanner] = useState(() => effectiveDraft?.showValueBanner ?? true);
    const [paymentTerms, setPaymentTerms] = useState(() => effectiveDraft?.paymentTerms ?? [
        { pct: 30, label: language === "en" ? "On signing" : "À la signature" },
        { pct: 30, label: language === "en" ? "Mid-project" : "À mi-chantier" },
        { pct: 30, label: language === "en" ? "Substantial completion" : "Fin substantielle des travaux" },
        { pct: 10, label: language === "en" ? "After final inspection" : "Après inspection finale" },
    ]);
    const [showPaymentSchedule, setShowPaymentSchedule] = useState(() => effectiveDraft?.showPaymentSchedule ?? true);
    const [timelinePhases, setTimelinePhases] = useState(() => effectiveDraft?.timelinePhases ?? []);
    const [showTimeline, setShowTimeline] = useState(() => effectiveDraft?.showTimeline ?? true);
    const [marketLow, setMarketLow] = useState(() => effectiveDraft?.marketLow ?? "");
    const [marketHigh, setMarketHigh] = useState(() => effectiveDraft?.marketHigh ?? "");
    const [marketRegion, setMarketRegion] = useState(() => effectiveDraft?.marketRegion ?? "");
    const [showSectionsPanel, setShowSectionsPanel] = useState(false);

    // ── Room dimensions (length × width × height in feet) ──
    const [roomLength, setRoomLength] = useState(() => effectiveDraft?.roomLength ?? "");
    const [roomWidth, setRoomWidth] = useState(() => effectiveDraft?.roomWidth ?? "");
    const [roomHeight, setRoomHeight] = useState(() => effectiveDraft?.roomHeight ?? "");
    const [showDimensions, setShowDimensions] = useState(() => effectiveDraft?.showDimensions ?? true);
    const [qualityTier, setQualityTier] = useState(() => effectiveDraft?.qualityTier ?? "mid");

    /* Scan localStorage for every saved submission draft (across all
       projects/rooms) and surface a chooser so the user can rescue a
       working state when the active project loaded empty. */
    const scanRecoverableDrafts = useCallback(() => {
        const out = [];
        try {
            for (let i = 0; i < window.localStorage.length; i++) {
                const k = window.localStorage.key(i);
                if (!k || !k.startsWith("desiagn-submission-draft::")) continue;
                try {
                    const raw = window.localStorage.getItem(k);
                    const v = JSON.parse(raw);
                    if (!v || typeof v !== "object") continue;
                    const labor = v.lines?.labor?.length || 0;
                    const material = v.lines?.material?.length || 0;
                    const misc = v.lines?.misc?.length || 0;
                    const lineScore = labor + material + misc;
                    const hasPhotos = !!(v.beforePhoto || v.beforePhoto2 || v.afterPhoto || v.afterPhoto2 || v.planPhoto1 || v.planPhoto2 || v.planPhoto3);
                    const hasMeta = !!(v.clientName || v.projectAddress || v.projectDescription || v.workDescription || v.quoteNumber || v.notes);
                    const hasMaterials = !!(v.customMaterialItems && Object.keys(v.customMaterialItems).length);
                    // Skip only truly empty drafts (no lines, no photos, no metadata, no custom materials)
                    if (lineScore === 0 && !hasPhotos && !hasMeta && !hasMaterials) continue;
                    const score = lineScore + (hasPhotos ? 2 : 0) + (hasMeta ? 1 : 0) + (hasMaterials ? 2 : 0);
                    const parts = k.split("::");
                    out.push({
                        key: k,
                        projectName: parts[1] || "(sans nom)",
                        room: parts[2] || "",
                        labor, material, misc, score,
                        sizeKb: Math.round((raw?.length || 0) / 1024),
                        clientName: v.clientName || "",
                        projectAddress: v.projectAddress || "",
                        quoteNumber: v.quoteNumber || "",
                        dateIssued: v.dateIssued || ""
                    });
                } catch (_) { /* skip */ }
            }
        } catch (_) { /* ignore */ }
        out.sort((a, b) => b.score - a.score);
        return out;
    }, []);

    const openRecoverPanel = useCallback(() => {
        setRecoverableDrafts(scanRecoverableDrafts());
        setShowRecoverPanel(true);
    }, [scanRecoverableDrafts]);

    const restoreDraft = useCallback((sourceKey) => {
        try {
            const raw = window.localStorage.getItem(sourceKey);
            if (!raw) {
                window.alert(language === "en" ? "This draft is no longer available." : "Ce brouillon n'est plus disponible.");
                return;
            }
            // Copy the source draft into the current project's slot, then reload
            // so React re-initialises from it cleanly.
            window.localStorage.setItem(localDraftKey, raw);
            window.alert(language === "en"
                ? "Draft restored. The page will now reload."
                : "Brouillon restauré. La page va se recharger.");
            window.location.reload();
        } catch (_e) {
            window.alert(language === "en" ? "Could not restore this draft." : "Impossible de restaurer ce brouillon.");
        }
    }, [localDraftKey, language]);

    // ── Persist draft to App state + localStorage backup ────────
    const draftTimerRef = useRef(null);
    const pendingDraftRef = useRef(null);

    /* Persist a draft synchronously to localStorage (best-effort, non-fatal
       on quota errors). This is the safety net that survives reloads even
       if the user never clicks "Save Project". */
    const persistLocalDraft = useCallback((payload) => {
        try {
            window.localStorage.setItem(localDraftKey, JSON.stringify(payload));
        } catch (_e) {
            // Quota exceeded: try without photos as a fallback so at least
            // text content survives.
            try {
                const slim = { ...payload, beforePhoto: null, beforePhoto2: null, afterPhoto: null, afterPhoto2: null, planPhoto1: null, planPhoto2: null, planPhoto3: null };
                window.localStorage.setItem(localDraftKey, JSON.stringify(slim));
            } catch (_e2) { /* give up silently */ }
        }
    }, [localDraftKey]);

    useEffect(() => {
        const payload = {
            quoteNumber, dateIssued, dateValid,
            contractorName, contractorAddress, contractorPhone, contractorEmail,
            contractorRbq, showRbq,
            contractorReviewUrl,
            clientName, clientAddress, clientPhone, clientEmail,
            selectedClientId,
            projectDescription, projectAddress, notes,
            workDescription, workSchedule, workDuration,
            taxesIncluded,
            beforePhoto, beforePhoto2, afterPhoto, afterPhoto2, planPhoto1, planPhoto2, planPhoto3,
            shareLinkUrl, shareLinkLabel, showShareQr,
            lines,
            showMaterials, showPhotos, showDetailedPrices, hidePrices,
            materialTradeAssignments, materialTradeOrder,
            customMaterialItems, removedMaterialRowIds,
            materialImageOverrides,
            lineCategoriesBySection: extraCategories,
            headerStyle, primaryColor, accentColor, docTextColor,
            pitchOverride, valueGuarantee, showCoverPage, coverPhotoOverride, showValueBanner,
            paymentTerms, showPaymentSchedule,
            timelinePhases, showTimeline,
            marketLow, marketHigh, marketRegion,
            roomLength, roomWidth, roomHeight, showDimensions, qualityTier
        };
        pendingDraftRef.current = payload;
        // Always write to localStorage immediately — the user never loses work
        persistLocalDraft(payload);
        if (!onSubmissionDraftChange) return;
        clearTimeout(draftTimerRef.current);
        draftTimerRef.current = setTimeout(() => {
            onSubmissionDraftChange(pendingDraftRef.current);
            pendingDraftRef.current = null;
        }, 200);
        return () => clearTimeout(draftTimerRef.current);
    }, [
        quoteNumber, dateIssued, dateValid,
        contractorName, contractorAddress, contractorPhone, contractorEmail,
        contractorRbq, showRbq,
        contractorReviewUrl,
        clientName, clientAddress, clientPhone, clientEmail,
        selectedClientId,
        projectDescription, projectAddress, notes,
        workDescription, workSchedule, workDuration,
        taxesIncluded,
        beforePhoto, beforePhoto2, afterPhoto, afterPhoto2, planPhoto1, planPhoto2, planPhoto3,
        shareLinkUrl, shareLinkLabel, showShareQr,
        lines,
        showMaterials, showPhotos, showDetailedPrices, hidePrices,
        materialTradeAssignments, materialTradeOrder,
        customMaterialItems, removedMaterialRowIds,
        materialImageOverrides,
        extraCategories,
        headerStyle, primaryColor, accentColor, docTextColor,
        pitchOverride, valueGuarantee, showCoverPage, coverPhotoOverride, showValueBanner,
        paymentTerms, showPaymentSchedule,
        timelinePhases, showTimeline,
        marketLow, marketHigh, marketRegion,
        roomLength, roomWidth, roomHeight, showDimensions, qualityTier,
        onSubmissionDraftChange,
        persistLocalDraft
    ]);

    /* On unmount, flush any pending debounced draft so the user doesn't lose
       the last edits (workDescription, workSchedule, workDuration, etc.) when
       they navigate away within the debounce window. */
    useEffect(() => {
        return () => {
            if (pendingDraftRef.current && onSubmissionDraftChange) {
                onSubmissionDraftChange(pendingDraftRef.current);
                pendingDraftRef.current = null;
            }
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /* Expose a synchronous flush function to the App via a ref. The App
       calls this BEFORE serialising the project for save, so the most
       recent edits land in submissionDraft state without waiting for the
       200 ms debounce. The flush also RETURNS the latest payload so the
       save handler can use it immediately (avoids the React batching
       delay between setSubmissionDraft and the next read). */
    useEffect(() => {
        if (!submissionDraftFlushRef) return;
        submissionDraftFlushRef.current = () => {
            const latest = pendingDraftRef.current;
            if (latest && onSubmissionDraftChange) {
                onSubmissionDraftChange(latest);
                clearTimeout(draftTimerRef.current);
                pendingDraftRef.current = null;
            }
            return latest;
        };
        return () => {
            if (submissionDraftFlushRef.current) {
                submissionDraftFlushRef.current = null;
            }
        };
    }, [submissionDraftFlushRef, onSubmissionDraftChange]);

    // ── Totals ────────────────────────────────────────────────────
    // Gross (avant escompte) — what the line items publicly cost.
    const laborTotalGross = sectionTotal(lines.labor);
    const materialTotalGross = sectionTotal(lines.material);
    const miscTotalGross = sectionTotal(lines.misc);
    const subtotalGross = laborTotalGross + materialTotalGross + miscTotalGross;
    // Net (après escompte par ligne) — what the client actually pays.
    const laborTotal = sectionTotalNet(lines.labor);
    const materialTotal = sectionTotalNet(lines.material);
    const miscTotal = sectionTotalNet(lines.misc);
    const subtotal = laborTotal + materialTotal + miscTotal;
    const discountAmount = subtotalGross - subtotal;
    const hasDiscount = discountAmount > 0;
    const tps = taxesIncluded ? Math.round(subtotal * TPS_RATE) : 0;
    const tvq = taxesIncluded ? Math.round(subtotal * TVQ_RATE) : 0;
    const grandTotal = subtotal + tps + tvq;

    // Range totals (only diverge from base totals when some line has multiple options).
    const materialTotalMin = sectionTotalMinNet(lines.material);
    const materialTotalMax = sectionTotalMaxNet(lines.material);
    const laborTotalMin = sectionTotalMinNet(lines.labor);
    const laborTotalMax = sectionTotalMaxNet(lines.labor);
    const miscTotalMin = sectionTotalMinNet(lines.misc);
    const miscTotalMax = sectionTotalMaxNet(lines.misc);
    const subtotalMin = laborTotalMin + materialTotalMin + miscTotalMin;
    const subtotalMax = laborTotalMax + materialTotalMax + miscTotalMax;
    const grandTotalMin = subtotalMin + (taxesIncluded ? Math.round(subtotalMin * TPS_RATE) + Math.round(subtotalMin * TVQ_RATE) : 0);
    const grandTotalMax = subtotalMax + (taxesIncluded ? Math.round(subtotalMax * TPS_RATE) + Math.round(subtotalMax * TVQ_RATE) : 0);
    const hasMaterialOptions = sectionHasOptions(lines.material);
    const hasAnyOptions = hasMaterialOptions || sectionHasOptions(lines.labor) || sectionHasOptions(lines.misc);

    /* For each multi-option line we want to show, inline beside that option,
       the FULL bill total (incl. taxes) the client would pay if that option
       were chosen. Other multi-option lines keep their currently-selected
       option, and single-price lines use their unit price. */
    const computeOptionBillTotal = useCallback((line, optionUnitPrice) => {
        const sumSection = (sectionLines) => sectionLines.reduce((sum, l) => {
            if (l.id === line.id) {
                const gross = (Number(l.qty) || 0) * (Number(optionUnitPrice) || 0);
                return sum + Math.round(gross * lineDiscountFactor(l));
            }
            return sum + lineTotalNet(l);
        }, 0);
        const sub = sumSection(lines.labor) + sumSection(lines.material) + sumSection(lines.misc);
        if (!taxesIncluded) return sub;
        return sub + Math.round(sub * TPS_RATE) + Math.round(sub * TVQ_RATE);
    }, [lines, taxesIncluded]);

    /* Build per-option scenarios for the bottom recap. With one multi-option
       line carrying N quotes, we get exactly N scenarios labelled Option 1,
       Option 2, … so the client sees one full grand total per choice. */
    const priceScenarios = useMemo(() => {
        if (!hasAnyOptions) return [];
        const allLines = [...lines.labor, ...lines.material, ...lines.misc];
        const multi = allLines.filter(lineHasOptions);
        if (multi.length === 0) return [];
        const SCENARIO_CAP = 12;
        let combos = [[]];
        for (const line of multi) {
            const next = [];
            for (const combo of combos) {
                for (const opt of getLineOptions(line)) {
                    next.push([...combo, { lineId: line.id, line, option: opt }]);
                    if (next.length >= SCENARIO_CAP) break;
                }
                if (next.length >= SCENARIO_CAP) break;
            }
            combos = next;
        }
        return combos.map((combo, idx) => {
            const overrides = new Map(combo.map((c) => [c.lineId, Number(c.option.unitPrice) || 0]));
            const computeSection = (sectionLines) => sectionLines.reduce((sum, l) => {
                const price = overrides.has(l.id) ? overrides.get(l.id) : lineActivePrice(l);
                return sum + Math.round((Number(l.qty) || 0) * price);
            }, 0);
            const labor = computeSection(lines.labor);
            const material = computeSection(lines.material);
            const misc = computeSection(lines.misc);
            const sub = labor + material + misc;
            const t1 = taxesIncluded ? Math.round(sub * TPS_RATE) : 0;
            const t2 = taxesIncluded ? Math.round(sub * TVQ_RATE) : 0;
            const grand = sub + t1 + t2;
            const choiceLines = combo.map((c) => {
                const baseDesc = String(c.line.description || "").split(" — ")[0].trim();
                const optLabel = String(c.option.label || "").trim();
                return { description: baseDesc, optionLabel: optLabel, unitPrice: Number(c.option.unitPrice) || 0 };
            });
            return {
                id: `scenario-${idx}`,
                title: `Option ${idx + 1}`,
                choices: choiceLines,
                labor, material, misc,
                subtotal: sub,
                tps: t1,
                tvq: t2,
                grandTotal: grand
            };
        });
    }, [lines, taxesIncluded, hasAnyOptions]);

    /* Per-line breakdown: for each multi-option line, show every option with
       the resulting GRAND TOTAL if that option were chosen (other lines keep
       their currently-selected price). This is more readable than a
       cartesian "Option 1 / Option 2 / Option 3" combo grid because the
       client sees, at a glance, the cost impact of each choice. */
    const optionBreakdowns = useMemo(() => {
        if (!hasAnyOptions) return [];
        const allLines = [...lines.labor, ...lines.material, ...lines.misc];
        const multi = allLines.filter(lineHasOptions);
        return multi.map((line) => {
            const opts = getLineOptions(line);
            const selectedId = line.selectedOptionId || opts[0]?.id;
            const baseDesc = String(line.description || "").split(" — ")[0].trim() || tx("Ligne");
            const optionRows = opts.map((opt, idx) => {
                const grand = computeOptionBillTotal(line, Number(opt.unitPrice) || 0);
                return {
                    id: opt.id,
                    label: String(opt.label || `Option ${idx + 1}`).trim() || `Option ${idx + 1}`,
                    optionNum: idx + 1,
                    unitPrice: Number(opt.unitPrice) || 0,
                    lineTotal: Math.round((Number(line.qty) || 0) * (Number(opt.unitPrice) || 0)),
                    grandTotal: grand,
                    isSelected: opt.id === selectedId
                };
            });
            const minGrand = Math.min(...optionRows.map((r) => r.grandTotal));
            const maxGrand = Math.max(...optionRows.map((r) => r.grandTotal));
            return {
                lineId: line.id,
                description: baseDesc,
                qty: Number(line.qty) || 0,
                unit: line.unit || "",
                options: optionRows,
                cheapestId: optionRows.find((r) => r.grandTotal === minGrand)?.id,
                priciestId: optionRows.find((r) => r.grandTotal === maxGrand)?.id
            };
        });
    }, [lines, computeOptionBillTotal, hasAnyOptions, tx]);

    const documentRef = useRef(null);
    const [isExporting, setIsExporting] = useState(false);
    const [isExportingBundle, setIsExportingBundle] = useState(false);

    /* ── Export project bundle (.zip ready for Dropbox / Drive) ──
     *
     * Builds a single ZIP containing:
     *  - 00-LISEZ-MOI.txt        : human-readable summary (client, project, totals)
     *  - 01-soumission.html      : self-contained HTML index (photos, materials,
     *                              prices, links) — opens locally in any browser.
     *  - 02-materiaux.csv        : every material line (cat, desc, qty, unit,
     *                              price, total, marchand_url, image_url)
     *  - 03-main-oeuvre.csv      : every labour line
     *  - 04-suppléments.csv      : misc lines (only if any)
     *  - 05-liens-utiles.txt     : every URL collected (shareLinkUrl + per-line
     *                              merchant URLs + image URLs)
     *  - photos/                 : every photo slot exported as JPEG
     *
     * Photos with a `data:` URL are embedded directly. External URLs are listed
     * in liens-utiles.txt so the user can drop the dossier into Dropbox and
     * still keep traceability of every reference image.
     */
    const handleExportBundle = useCallback(async () => {
        if (isExportingBundle) return;
        setIsExportingBundle(true);
        try {
            const JSZipMod = await import("jszip");
            const JSZip = JSZipMod.default || JSZipMod;
            const zip = new JSZip();

            const safeName = (s, fallback) => {
                const cleaned = String(s || "").trim().replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, "_").slice(0, 80);
                return cleaned || fallback || "projet";
            };
            const csvCell = (s) => {
                const v = s == null ? "" : String(s);
                return /[",;\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
            };
            const escapeHtml = (s) => String(s == null ? "" : s)
                .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
            const dataUrlToBlob = (dataUrl) => {
                if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) return null;
                try {
                    const [meta, b64] = dataUrl.split(",");
                    const mime = (meta.match(/data:([^;]+)/) || [])[1] || "application/octet-stream";
                    const bin = atob(b64);
                    const arr = new Uint8Array(bin.length);
                    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
                    return { blob: new Blob([arr], { type: mime }), ext: (mime.split("/")[1] || "bin").split("+")[0] };
                } catch (_e) { return null; }
            };

            const sectionPicked = (sectionLines) => (Array.isArray(sectionLines) ? sectionLines : []).map((line) => {
                if (Array.isArray(line.options) && line.options.length > 0) {
                    const sel = line.options.find((o) => o.id === line.selectedOptionId) || line.options[0];
                    return {
                        category: line.category || "",
                        description: sel?.description || line.description || "",
                        qty: Number(sel?.qty ?? line.qty ?? 1) || 0,
                        unit: sel?.unit || line.unit || "",
                        unitPrice: Number(sel?.unitPrice ?? line.unitPrice ?? 0) || 0,
                        merchantUrl: sel?.merchantUrl || line.merchantUrl || "",
                        imageUrl: sel?.imageUrl || line.imageUrl || ""
                    };
                }
                return {
                    category: line.category || "",
                    description: line.description || "",
                    qty: Number(line.qty || 1) || 0,
                    unit: line.unit || "",
                    unitPrice: Number(line.unitPrice || 0) || 0,
                    merchantUrl: line.merchantUrl || "",
                    imageUrl: line.imageUrl || ""
                };
            });

            const matRows = sectionPicked(lines.material);
            const labRows = sectionPicked(lines.labor);
            const miscRows = sectionPicked(lines.misc);
            const totalOf = (rows) => rows.reduce((s, r) => s + r.qty * r.unitPrice, 0);
            const matTotal = totalOf(matRows);
            const labTotal = totalOf(labRows);
            const miscT = totalOf(miscRows);
            const sub = matTotal + labTotal + miscT;
            const tps = taxesIncluded ? Math.round(sub * TPS_RATE) : 0;
            const tvq = taxesIncluded ? Math.round(sub * TVQ_RATE) : 0;
            const grand = sub + tps + tvq;

            // ── Photos folder ──────────────────────────────────────
            const photoSlots = [
                { key: "avant_1", url: beforePhoto, label: "Avant 1" },
                { key: "avant_2", url: beforePhoto2, label: "Avant 2" },
                { key: "apres_1", url: afterPhoto, label: "Après 1" },
                { key: "apres_2", url: afterPhoto2, label: "Après 2" },
                { key: "plan_1",  url: planPhoto1,  label: "Plan 1" },
                { key: "plan_2",  url: planPhoto2,  label: "Plan 2" },
                { key: "plan_3",  url: planPhoto3,  label: "Plan 3" }
            ];
            const photosFolder = zip.folder("photos");
            const embeddedPhotos = []; // { key, label, fileName }
            const externalPhotos = []; // { label, url }
            for (const slot of photoSlots) {
                if (!slot.url) continue;
                const decoded = dataUrlToBlob(slot.url);
                if (decoded) {
                    const fileName = `${slot.key}.${decoded.ext === "jpeg" ? "jpg" : decoded.ext}`;
                    photosFolder.file(fileName, decoded.blob);
                    embeddedPhotos.push({ ...slot, fileName });
                } else {
                    externalPhotos.push({ label: slot.label, url: slot.url });
                }
            }

            // Material image dataURLs → photos/materiaux/
            const matImagesFolder = photosFolder.folder("materiaux");
            const embeddedMatImages = new Map(); // index → fileName
            matRows.forEach((row, idx) => {
                if (!row.imageUrl) return;
                const decoded = dataUrlToBlob(row.imageUrl);
                if (decoded) {
                    const fileName = `mat_${String(idx + 1).padStart(3, "0")}.${decoded.ext === "jpeg" ? "jpg" : decoded.ext}`;
                    matImagesFolder.file(fileName, decoded.blob);
                    embeddedMatImages.set(idx, fileName);
                }
            });

            // ── CSV files ──────────────────────────────────────────
            const csvHeader = ["Catégorie", "Description", "Qté", "Unité", "Prix unitaire", "Total", "Lien marchand", "Lien image"];
            const buildCsv = (rows) => [
                csvHeader.join(";"),
                ...rows.map((r) => [
                    csvCell(r.category),
                    csvCell(r.description),
                    csvCell(r.qty),
                    csvCell(r.unit),
                    csvCell(r.unitPrice.toFixed(2)),
                    csvCell((r.qty * r.unitPrice).toFixed(2)),
                    csvCell(r.merchantUrl),
                    csvCell(r.imageUrl && r.imageUrl.startsWith("data:") ? "(image embarquée)" : r.imageUrl)
                ].join(";"))
            ].join("\r\n");
            zip.file("02-materiaux.csv", "\ufeff" + buildCsv(matRows));
            zip.file("03-main-oeuvre.csv", "\ufeff" + buildCsv(labRows));
            if (miscRows.length > 0) {
                zip.file("04-supplements.csv", "\ufeff" + buildCsv(miscRows));
            }

            // ── Liens utiles ──────────────────────────────────────
            const linkLines = [];
            linkLines.push("LIENS UTILES — " + (projectDescription || currentProjectName || "Projet"));
            linkLines.push("=".repeat(60));
            if (shareLinkUrl) {
                linkLines.push("");
                linkLines.push("Galerie / vidéo principale :");
                linkLines.push(`  ${shareLinkLabel || "Photos & vidéo"} : ${shareLinkUrl}`);
            }
            if (externalPhotos.length > 0) {
                linkLines.push("");
                linkLines.push("Photos externes (URL non téléchargeable) :");
                externalPhotos.forEach((p) => linkLines.push(`  ${p.label} : ${p.url}`));
            }
            const matLinks = matRows.filter((r) => r.merchantUrl || (r.imageUrl && !r.imageUrl.startsWith("data:")));
            if (matLinks.length > 0) {
                linkLines.push("");
                linkLines.push("Liens matériaux :");
                matRows.forEach((r, i) => {
                    if (!r.merchantUrl && !(r.imageUrl && !r.imageUrl.startsWith("data:"))) return;
                    linkLines.push(`  [${i + 1}] ${r.description}`);
                    if (r.merchantUrl) linkLines.push(`       Marchand : ${r.merchantUrl}`);
                    if (r.imageUrl && !r.imageUrl.startsWith("data:")) linkLines.push(`       Image    : ${r.imageUrl}`);
                });
            }
            zip.file("05-liens-utiles.txt", linkLines.join("\r\n"));

            // ── README ─────────────────────────────────────────────
            const readme = [
                "DOSSIER DE PROJET — " + (projectDescription || currentProjectName || "Renovation"),
                "=".repeat(70),
                "",
                `Soumission n° : ${quoteNumber || "—"}`,
                `Date           : ${dateIssued || ""}`,
                `Valide jusqu'au: ${dateValid || ""}`,
                "",
                `Client         : ${clientName || "—"}`,
                `Adresse        : ${clientAddress || projectAddress || "—"}`,
                "",
                `Entrepreneur   : ${contractorName || "—"}`,
                "",
                "TOTAUX",
                "------",
                `Main-d'œuvre   : ${formatCAD(labTotal)}`,
                `Matériaux      : ${formatCAD(matTotal)}`,
                miscRows.length > 0 ? `Suppléments    : ${formatCAD(miscT)}` : null,
                `Sous-total     : ${formatCAD(sub)}`,
                taxesIncluded ? `TPS (5%)       : ${formatCAD(tps)}` : null,
                taxesIncluded ? `TVQ (9.975%)   : ${formatCAD(tvq)}` : null,
                `TOTAL          : ${formatCAD(grand)}`,
                "",
                "CONTENU DU DOSSIER",
                "------------------",
                "  01-soumission.html   Vue web complète (à ouvrir dans un navigateur)",
                "  02-materiaux.csv     Liste des matériaux (Excel / Sheets)",
                "  03-main-oeuvre.csv   Liste de la main-d'œuvre",
                miscRows.length > 0 ? "  04-supplements.csv   Suppléments" : null,
                "  05-liens-utiles.txt  Tous les liens (Dropbox, marchands, images)",
                `  photos/              ${embeddedPhotos.length} photo(s) avant/après/plans`,
                `  photos/materiaux/    ${embeddedMatImages.size} image(s) de matériaux`,
                "",
                "Glissez ce dossier dans Dropbox / Drive pour l'envoyer au client."
            ].filter(Boolean).join("\r\n");
            zip.file("00-LISEZ-MOI.txt", readme);

            // ── Self-contained HTML index ──────────────────────────
            const photoCardsHtml = embeddedPhotos.map((p) => `
                <figure class="photo-card">
                    <img src="photos/${p.fileName}" alt="${escapeHtml(p.label)}" />
                    <figcaption>${escapeHtml(p.label)}</figcaption>
                </figure>`).join("");
            const matRowsHtml = matRows.map((r, i) => {
                const imgFile = embeddedMatImages.get(i);
                const imgCell = imgFile
                    ? `<img class="mat-thumb" src="photos/materiaux/${imgFile}" alt="" />`
                    : (r.imageUrl && !r.imageUrl.startsWith("data:")
                        ? `<a href="${escapeHtml(r.imageUrl)}" target="_blank" rel="noopener">image</a>` : "");
                const merchantCell = r.merchantUrl
                    ? `<a href="${escapeHtml(r.merchantUrl)}" target="_blank" rel="noopener">marchand</a>` : "";
                return `<tr>
                    <td>${imgCell}</td>
                    <td>${escapeHtml(r.category)}</td>
                    <td>${escapeHtml(r.description)}</td>
                    <td class="num">${r.qty}</td>
                    <td>${escapeHtml(r.unit)}</td>
                    <td class="num">${formatCAD(r.unitPrice)}</td>
                    <td class="num">${formatCAD(r.qty * r.unitPrice)}</td>
                    <td>${merchantCell}</td>
                </tr>`;
            }).join("");
            const labRowsHtml = labRows.map((r) => `<tr>
                <td>${escapeHtml(r.category)}</td>
                <td>${escapeHtml(r.description)}</td>
                <td class="num">${r.qty}</td>
                <td>${escapeHtml(r.unit)}</td>
                <td class="num">${formatCAD(r.unitPrice)}</td>
                <td class="num">${formatCAD(r.qty * r.unitPrice)}</td>
            </tr>`).join("");
            const html = `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8" />
<title>${escapeHtml(projectDescription || currentProjectName || "Projet")} — Dossier</title>
<style>
  body { font-family: "Inter", system-ui, sans-serif; color: #1f1710; background: #faf6ee; margin: 0; padding: 32px; max-width: 1100px; margin-left: auto; margin-right: auto; }
  h1 { font-family: "Cormorant Garamond", Georgia, serif; font-size: 36px; margin: 0 0 6px; }
  h2 { font-family: "Cormorant Garamond", Georgia, serif; font-size: 24px; margin: 32px 0 12px; border-bottom: 1px solid #d9c89a; padding-bottom: 6px; }
  .meta { color: #5b4f3d; margin-bottom: 24px; line-height: 1.6; }
  .meta strong { color: #1f1710; }
  .photos { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
  .photo-card { margin: 0; background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 4px rgba(0,0,0,0.06); }
  .photo-card img { width: 100%; height: 200px; object-fit: cover; display: block; }
  .photo-card figcaption { padding: 8px 10px; font-size: 13px; color: #5b4f3d; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { padding: 8px 10px; text-align: left; border-bottom: 1px solid #ece1c7; vertical-align: top; }
  th { background: #f0e6d0; font-weight: 600; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .mat-thumb { width: 56px; height: 56px; object-fit: cover; border-radius: 4px; }
  .totals { margin-top: 18px; background: #fff; padding: 16px 20px; border-radius: 8px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); }
  .totals .row { display: flex; justify-content: space-between; padding: 4px 0; }
  .totals .row.grand { font-size: 18px; font-weight: 700; border-top: 2px solid #1f1710; margin-top: 8px; padding-top: 10px; }
  .share-cta { background: linear-gradient(180deg,#fbf6ec,#f6efdf); padding: 14px 18px; border-radius: 10px; border: 1px solid rgba(200,150,12,0.22); margin: 24px 0; }
  .share-cta a { color: #8a6112; }
  a { color: #8a6112; }
</style></head><body>
  <h1>${escapeHtml(projectDescription || currentProjectName || "Projet")}</h1>
  <div class="meta">
    <div><strong>Soumission</strong> ${escapeHtml(quoteNumber || "")} &middot; ${escapeHtml(dateIssued || "")}</div>
    <div><strong>Client</strong> ${escapeHtml(clientName || "")}</div>
    <div><strong>Adresse</strong> ${escapeHtml(clientAddress || projectAddress || "")}</div>
    <div><strong>Entrepreneur</strong> ${escapeHtml(contractorName || "")}</div>
  </div>
  ${shareLinkUrl ? `<div class="share-cta"><strong>${escapeHtml(shareLinkLabel || "Photos & vidéo")}</strong> &middot; <a href="${escapeHtml(shareLinkUrl)}" target="_blank" rel="noopener">${escapeHtml(shareLinkUrl)}</a></div>` : ""}
  ${embeddedPhotos.length > 0 ? `<h2>Photos du projet</h2><div class="photos">${photoCardsHtml}</div>` : ""}
  ${matRows.length > 0 ? `<h2>Matériaux (${matRows.length})</h2>
    <table><thead><tr><th></th><th>Catégorie</th><th>Description</th><th class="num">Qté</th><th>Unité</th><th class="num">Prix</th><th class="num">Total</th><th>Lien</th></tr></thead>
    <tbody>${matRowsHtml}</tbody></table>` : ""}
  ${labRows.length > 0 ? `<h2>Main-d'œuvre (${labRows.length})</h2>
    <table><thead><tr><th>Catégorie</th><th>Description</th><th class="num">Qté</th><th>Unité</th><th class="num">Prix</th><th class="num">Total</th></tr></thead>
    <tbody>${labRowsHtml}</tbody></table>` : ""}
  <div class="totals">
    <div class="row"><span>Main-d'œuvre</span><span>${formatCAD(labTotal)}</span></div>
    <div class="row"><span>Matériaux</span><span>${formatCAD(matTotal)}</span></div>
    ${miscRows.length > 0 ? `<div class="row"><span>Suppléments</span><span>${formatCAD(miscT)}</span></div>` : ""}
    <div class="row"><span>Sous-total</span><span>${formatCAD(sub)}</span></div>
    ${taxesIncluded ? `<div class="row"><span>TPS (5 %)</span><span>${formatCAD(tps)}</span></div>` : ""}
    ${taxesIncluded ? `<div class="row"><span>TVQ (9,975 %)</span><span>${formatCAD(tvq)}</span></div>` : ""}
    <div class="row grand"><span>Total</span><span>${formatCAD(grand)}</span></div>
  </div>
</body></html>`;
            zip.file("01-soumission.html", html);

            // ── Generate & download ────────────────────────────────
            const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
            const stamp = (dateIssued || new Date().toISOString().slice(0, 10));
            const fileName = `Dossier_${safeName(clientName || currentProjectName || "projet")}_${stamp}.zip`;
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 2000);
        } catch (err) {
            console.error("[bundle export] failed", err);
            window.alert((language === "en" ? "Export failed: " : "Échec de l'export : ") + (err?.message || err));
        } finally {
            setIsExportingBundle(false);
        }
    }, [
        isExportingBundle, lines, taxesIncluded,
        beforePhoto, beforePhoto2, afterPhoto, afterPhoto2, planPhoto1, planPhoto2, planPhoto3,
        shareLinkUrl, shareLinkLabel,
        clientName, clientAddress, contractorName,
        currentProjectName, projectDescription, projectAddress,
        quoteNumber, dateIssued, dateValid, language
    ]);

    /* ── Fast native print (kept as a quick alternative) ────────────── */
    // eslint-disable-next-line no-unused-vars
    const handleNativePrint = useCallback(() => {
        const docEl = documentRef.current;
        if (!docEl) { window.print(); return; }

        const PRINT_STYLE_ID = "sub-fast-print-style";
        const existing = document.getElementById(PRINT_STYLE_ID);
        if (existing) existing.remove();

        const style = document.createElement("style");
        style.id = PRINT_STYLE_ID;
        style.media = "print";
        style.textContent = `
            @page { size: A4; margin: 14mm 12mm; }
            html, body {
                background: #ffffff !important;
                color: #111 !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
            }
            /* Hide everything by default during print, then re-show only the
               submission document and its ancestors. */
            body * { visibility: hidden !important; }
            .submission-document, .submission-document * { visibility: visible !important; }
            /* Promote the submission document to fill the printable page. */
            .submission-document {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                max-width: 100% !important;
                margin: 0 !important;
                padding: 0 !important;
                background: #ffffff !important;
                color: #111 !important;
                border: none !important;
                box-shadow: none !important;
                border-radius: 0 !important;
                backdrop-filter: none !important;
            }
            /* Strip editor-only affordances. */
            .no-print, .submission-toolbar, .sub-theme-panel,
            .sub-sections-panel, .sub-cover-photo-controls,
            .sub-share-qr-controls, .sub-share-qr-error,
            .sub-doc-logo-overlay { display: none !important; }
            /* Make editable inputs render as static text in print. */
            .submission-document input, .submission-document textarea {
                border: none !important;
                background: transparent !important;
                color: #111 !important;
                box-shadow: none !important;
                resize: none !important;
                padding: 0 !important;
            }
            .submission-document .sub-doc-rbq { color: #444 !important; }
            /* Avoid breaking key blocks across pages. */
            .sub-doc-header, .sub-cover-page, .sub-photos-montage,
            .sub-share-qr, .sub-review-qr, .sub-scenario-card,
            .sub-option-breakdown-card, .sub-material-card,
            .sub-doc-schedule-day-group, .sub-clause-block,
            .sub-doc-notes, .sub-doc-footer,
            .sub-pdf-paragraph, tr {
                break-inside: avoid !important;
                page-break-inside: avoid !important;
            }
            .sub-doc-work-section { break-before: auto !important; }
        `;
        document.head.appendChild(style);

        const cleanup = () => {
            const el = document.getElementById(PRINT_STYLE_ID);
            if (el) el.remove();
            window.removeEventListener("afterprint", cleanup);
        };
        window.addEventListener("afterprint", cleanup);
        /* Safety net: Firefox sometimes does not fire afterprint reliably. */
        setTimeout(cleanup, 60_000);

        /* Give the browser one paint to apply the print stylesheet, then
           open the native print dialog. */
        requestAnimationFrame(() => {
            try { window.print(); } catch (e) {
                console.error("[Submission] window.print failed", e);
                cleanup();
            }
        });
    }, []);

    /* ── Direct-download PDF export ───────────────────────────────────
       Builds a PDF in-browser and triggers a one-click download (no
       print dialog). Uses a cloned DOM tree → html2canvas → jsPDF.
       Speed optimisations applied (lower scale, short image timeouts,
       yield between blocks) so the UI stays responsive. After the file
       is saved we asynchronously kick the heavier pipelines (cloud sync,
       project versioning) without blocking the user. */
    const handlePrint = useCallback(async () => {
        const docEl = documentRef.current;
        if (!docEl) { window.print(); return; }
        if (isExporting) return;

        /* Warn the user up-front about the prep time. The raster pipeline
           runs entirely on the client (html2canvas + jsPDF) and typically
           takes 30-90 seconds depending on the number of photos, options
           and clauses. Letting them confirm avoids the "is it frozen?"
           panic when the button shows "Préparation…" for a while. */
        const warn = language === "en"
            ? "Preparing the PDF runs locally in your browser and usually takes 60 to 120 seconds (longer for very photo-heavy quotes). Keep this tab open during the export.\n\nProceed?"
            : "La préparation du PDF se fait localement dans votre navigateur et prend en général 60 à 120 secondes (plus long pour les soumissions avec beaucoup de photos). Gardez cet onglet ouvert pendant l'export.\n\nContinuer ?";
        try {
            if (typeof window !== "undefined" && typeof window.confirm === "function") {
                if (!window.confirm(warn)) return;
            }
        } catch (_e) { /* non-interactive env, just proceed */ }

        setIsExporting(true);
        const __pdfStartedAt = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();

        /* Replace each <input>/<textarea> in the clone with a static block.
           For textareas we additionally split the content by blank lines so
           every paragraph becomes its own packable PDF block (avoids text
           being cut across page breaks). */
        const buildClone = () => {
            const clone = docEl.cloneNode(true);
            const inputs = docEl.querySelectorAll("input");
            const cInputs = clone.querySelectorAll("input");
            inputs.forEach((src, i) => {
                const dst = cInputs[i];
                if (!dst || !dst.parentNode) return;
                const span = document.createElement("span");
                span.className = (dst.className || "") + " sub-pdf-text";
                let value = src.value != null ? String(src.value) : "";
                if (src.type === "date" && value) {
                    try {
                        const d = new Date(value);
                        if (!Number.isNaN(d.getTime())) {
                            value = d.toLocaleDateString(language === "en" ? "en-CA" : "fr-CA");
                        }
                    } catch (_e) {}
                }
                /* Format price-option unit-price inputs as currency so the
                   PDF shows "199,00 $" instead of "199". */
                if (src.classList && src.classList.contains("sub-price-option-price") && value !== "") {
                    const n = Number(value);
                    if (!Number.isNaN(n)) value = formatCAD(n);
                }
                span.textContent = value || "\u00A0";
                dst.parentNode.replaceChild(span, dst);
            });
            const tas = docEl.querySelectorAll("textarea");
            const cTas = clone.querySelectorAll("textarea");
            tas.forEach((src, i) => {
                const dst = cTas[i];
                if (!dst || !dst.parentNode) return;
                const wrap = document.createElement("div");
                wrap.className = (dst.className || "") + " sub-pdf-textarea";
                const raw = src.value != null ? String(src.value) : "";
                const lines = raw.split(/\n/);
                const flushBuf = (buf) => {
                    if (!buf.length) return;
                    const p = document.createElement("p");
                    p.className = "sub-pdf-paragraph";
                    // Preserve simple soft-wraps inside a "logical" paragraph
                    p.textContent = buf.join("\n");
                    wrap.appendChild(p);
                };
                let buf = [];
                for (const line of lines) {
                    if (line.trim() === "") {
                        flushBuf(buf);
                        buf = [];
                    } else {
                        buf.push(line);
                    }
                }
                flushBuf(buf);
                if (!wrap.children.length) {
                    const p = document.createElement("p");
                    p.className = "sub-pdf-paragraph sub-pdf-paragraph--placeholder";
                    p.textContent = "\u00A0";
                    wrap.appendChild(p);
                }
                dst.parentNode.replaceChild(wrap, dst);
            });
            /* Rich-text editors → static paragraphs (preserving inline
               formatting: bold/italic/underline/font-family/font-size). We
               split the editor's HTML into block-level chunks (top-level
               <p>/<div>/<ul>/<ol>/<li>) so each becomes its own packable
               .sub-pdf-paragraph. Inline elements <span>/<b>/<i>/<u>/<font>
               are preserved as-is. */
            const richEditors = clone.querySelectorAll(".sub-rich-editor");
            richEditors.forEach((dst) => {
                if (!dst || !dst.parentNode) return;
                const wrap = document.createElement("div");
                /* Strip the contentEditable styling but keep typography hooks. */
                wrap.className = "sub-pdf-textarea sub-rich-block";
                const html = (dst.innerHTML || "").trim();

                /* Helper: turn a node-list of HTMLElements into paragraphs. */
                const appendParagraph = (innerHtml) => {
                    const trimmed = String(innerHtml || "").trim();
                    if (!trimmed) return;
                    const p = document.createElement("p");
                    p.className = "sub-pdf-paragraph";
                    p.innerHTML = trimmed;
                    wrap.appendChild(p);
                };

                if (!html) {
                    const p = document.createElement("p");
                    p.className = "sub-pdf-paragraph sub-pdf-paragraph--placeholder";
                    p.textContent = "\u00A0";
                    wrap.appendChild(p);
                } else {
                    /* Use a temp container so we can walk children safely. */
                    const tmp = document.createElement("div");
                    tmp.innerHTML = html;
                    const blockTags = new Set(["P", "DIV", "UL", "OL", "LI", "BLOCKQUOTE", "H1", "H2", "H3", "H4", "PRE"]);
                    let inlineBuffer = "";
                    const flushInline = () => {
                        if (inlineBuffer.trim()) appendParagraph(inlineBuffer);
                        inlineBuffer = "";
                    };
                    /* Splits a chunk of HTML into paragraphs at every <br>
                       boundary. This way each visual line gets its own
                       .sub-pdf-paragraph and becomes a safe break point. */
                    const splitOnBreaks = (innerHtml) => {
                        if (!innerHtml) return;
                        const parts = String(innerHtml).split(/<br\s*\/?>/i);
                        for (const part of parts) {
                            if (part.trim()) appendParagraph(part);
                        }
                    };
                    for (const child of Array.from(tmp.childNodes)) {
                        if (child.nodeType === 1 && blockTags.has(child.tagName)) {
                            flushInline();
                            if (child.tagName === "UL" || child.tagName === "OL") {
                                /* Each <li> becomes its own paragraph so a
                                   long list can break safely between bullets. */
                                Array.from(child.children).forEach((li) => {
                                    appendParagraph(`<span class="sub-pdf-bullet">•</span> ${li.innerHTML}`);
                                });
                            } else {
                                splitOnBreaks(child.innerHTML || child.textContent || "");
                            }
                        } else if (child.nodeType === 1 && child.tagName === "BR") {
                            /* Standalone <br> at the top level → flush */
                            flushInline();
                        } else {
                            inlineBuffer += child.nodeType === 1 ? child.outerHTML : (child.textContent || "");
                        }
                    }
                    flushInline();
                    if (!wrap.children.length) {
                        const p = document.createElement("p");
                        p.className = "sub-pdf-paragraph sub-pdf-paragraph--placeholder";
                        p.textContent = "\u00A0";
                        wrap.appendChild(p);
                    }
                }

                dst.parentNode.replaceChild(wrap, dst);
            });
            /* Toolbars and placeholders never appear in the PDF. */
            clone.querySelectorAll(".sub-rich-toolbar, .sub-rich-placeholder").forEach((n) => n.remove());
            clone.querySelectorAll(".no-print").forEach((n) => n.remove());
            return clone;
        };

        /* Walk the cloned document and pick the elements that should each
           render on their own (and never be split across page breaks). The
           order here drives the final PDF reading order. */
        const collectPdfBlocks = (clone) => {
            const out = [];
            const seen = new Set();
            const push = (el) => { if (el && !seen.has(el)) { seen.add(el); out.push(el); } };

            // ─── Page 1 reserved for letterhead + cover ───
            // Stack: BANNER (logo) → cover photo → letterhead (contact + QR).
            // The descriptif starts on page 2 (forced via __forcePageAfter).
            const cover = clone.querySelector(".sub-cover-page");
            const banner = clone.querySelector(".sub-doc-banner");
            const titleRow = clone.querySelector(".sub-doc-title-row");
            const titleDivider = clone.querySelector(".sub-doc-title-divider");
            const header = clone.querySelector(".sub-doc-header");
            // Drop redundant title row (info already on cover hero)
            if (cover) {
                if (titleRow) titleRow.remove();
                if (titleDivider) titleDivider.remove();
                /* html2canvas does NOT honor `object-fit: cover` on <img>
                   elements — it stretches the image to fill its box, which
                   visibly deforms the cover photo in the rendered PDF.
                   Workaround: swap the <img> for a <div> whose
                   `background-image` + `background-size: cover` is honored
                   correctly by the rasterizer. The image keeps its original
                   aspect ratio and is centered + cropped naturally. */
                const coverImg = cover.querySelector(".sub-cover-image");
                if (coverImg && coverImg.src) {
                    const safeUrl = String(coverImg.src).replace(/"/g, '\\"');
                    const bg = document.createElement("div");
                    bg.className = "sub-cover-image sub-cover-image--bg";
                    bg.setAttribute(
                        "style",
                        [
                            "position:absolute",
                            "inset:0",
                            "width:100%",
                            "height:100%",
                            `background-image:url("${safeUrl}")`,
                            "background-size:cover",
                            "background-position:center center",
                            "background-repeat:no-repeat",
                            "background-color:#0f172a"
                        ].join(";")
                    );
                    coverImg.parentNode.replaceChild(bg, coverImg);
                }
            }
            if (cover || banner || header) {
                const firstPage = document.createElement("div");
                firstPage.className = "sub-pdf-firstpage";
                const anchor = banner || cover || header;
                anchor.parentNode.insertBefore(firstPage, anchor);
                // Order: banner (logo) → cover photo → letterhead
                [banner, cover, header].forEach((el) => { if (el && el.isConnected) firstPage.appendChild(el); });
                     /* Page 1 must stay visually continuous: if the composite
                         banner + cover + letterhead ends up taller than the
                         printable area, scale the whole composition down to fit
                         instead of splitting the QR/letterhead onto page 2. */
                     firstPage.__forcePageAfter = true; // descriptif on next page
                     firstPage.__scaleToFitPage = true;
                     push(firstPage);
            }

            // Descriptif: header + paragraphs grouped by numbered point
            // ("1. ", "2. ", etc.) so an entire point stays on one page.
            const work = clone.querySelector(".sub-doc-work-section");
            if (work) {
                const lbl = work.querySelector(".sub-doc-section-label");
                push(lbl);
                const paragraphs = Array.from(work.querySelectorAll(".sub-pdf-paragraph"));
                /* A "heading" paragraph is one that starts with a numbered
                   point ("1.", "2."), is wrapped in <strong>, or is in
                   parentheses (sub-title like "(Incluant fermeture des murs…)"). */
                const isPointHeading = (p) => {
                    const txt = (p.textContent || "").trim();
                    if (/^\d+\s*[.)]\s+/.test(txt)) return true;
                    return false;
                };
                const isMainHeading = (p) => {
                    const txt = (p.textContent || "").trim();
                    if (/^•?\s*DESCRIPTIF/i.test(txt)) return true;
                    if (/^[•·]?\s*[A-ZÉÈÀÂÊÎÔÛ][^a-z]{6,}/.test(txt) && txt.length < 120) return true;
                    return false;
                };
                let currentGroup = null;
                const closeGroup = () => {
                    if (currentGroup && currentGroup.children.length) push(currentGroup);
                    currentGroup = null;
                };
                paragraphs.forEach((p) => {
                    if (isMainHeading(p)) {
                        closeGroup();
                        push(p);
                        return;
                    }
                    if (isPointHeading(p)) {
                        closeGroup();
                        currentGroup = document.createElement("div");
                        currentGroup.className = "sub-pdf-point-group";
                        p.parentNode.insertBefore(currentGroup, p);
                        currentGroup.appendChild(p);
                        return;
                    }
                    if (currentGroup) {
                        currentGroup.appendChild(p);
                    } else {
                        push(p);
                    }
                });
                closeGroup();
            }

            // Photos – render the whole montage as a single block so images stay together
            push(clone.querySelector(".sub-photos-section"));

            // Project gallery QR (Dropbox / Drive / YouTube link) — scanned
            // by the client to open the full project photo folder. Lives
            // between the photo montage and the pricing table in the live
            // UI, so we mirror that order in the PDF.
            const shareQr = clone.querySelector(".sub-share-qr");
            if (shareQr) push(shareQr);

            // Pricing table — header + each row group as its own block to
            // avoid splitting individual rows mid-cell.
            const tableWrap = clone.querySelector(".sub-doc-table-wrapper");
            if (tableWrap) push(tableWrap);

            // Market positioning bar — situates this quote in the local
            // market range (renders below the pricing table).
            push(clone.querySelector(".sub-market-section"));

            // Budget breakdown donut chart (labor / materials / misc).
            push(clone.querySelector(".sub-budget-chart-section"));

            // Budget priorities card (entry-level vs current scenario).
            push(clone.querySelector(".sub-budget-priorities-card"));

            // Payment plan table.
            push(clone.querySelector(".sub-payment-section"));

            // Pricing scenarios (Option 1 / 2 / 3) – keep together
            push(clone.querySelector(".sub-scenarios-section"));

            // Selected materials board
            push(clone.querySelector(".sub-materials-section"));

            // Schedule: keep the descriptif together by day and start it on a fresh page.
            const sched = clone.querySelector(".sub-doc-schedule-section");
            if (sched) {
                const scheduleParagraphs = Array.from(sched.querySelectorAll(".sub-doc-schedule-detail .sub-pdf-paragraph"));
                let currentDayGroup = null;
                scheduleParagraphs.forEach((p) => {
                    const txt = (p.textContent || "").trim();
                    const startsNewDay = /^(jour|day|week|semaine|sem\.?)[\s\-–:]*[0-9ivxlcdm]+/i.test(txt);
                    if (startsNewDay || !currentDayGroup) {
                        currentDayGroup = document.createElement("div");
                        currentDayGroup.className = "sub-doc-schedule-day-group";
                        p.parentNode.insertBefore(currentDayGroup, p);
                    }
                    currentDayGroup.appendChild(p);
                });
                sched.__preferFreshPage = true;
                push(sched);
            }

            // Notes + legal clauses + signatures: keep the closing packet
            // together when it can fit on one page, so the signatures do
            // not spill onto a nearly empty last page.
            const notes = clone.querySelector(".sub-doc-notes");
            const clauses = clone.querySelector(".sub-doc-clauses");
            const footer = clone.querySelector(".sub-doc-footer");
            const endPackNodes = [notes, clauses, footer].filter((el) => el && el.isConnected);
            if (endPackNodes.length > 0) {
                const endPack = document.createElement("div");
                endPack.className = "sub-pdf-end-pack";
                const anchor = endPackNodes[0];
                anchor.parentNode.insertBefore(endPack, anchor);
                endPackNodes.forEach((el) => {
                    if (el && el.isConnected) endPack.appendChild(el);
                });
                push(endPack);
            }

            return out.filter((n) => n && n.isConnected !== false);
        };

        const stage = document.createElement("div");
        stage.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;background:#fff;color:#111;z-index:-1;font-family:'Inter','Sora',sans-serif;";
        const clone = buildClone();
        clone.style.maxWidth = "100%";
        clone.style.margin = "0";
        clone.style.padding = "0";
        clone.style.background = "#fff";
        clone.style.color = "#1a1d1f";
        clone.style.border = "none";
        clone.style.boxShadow = "none";
        clone.style.borderRadius = "0";
        clone.style.backdropFilter = "none";
        const styleTag = document.createElement("style");
        const accent = primaryColor;
        const accentSoft = hexToRgba(primaryColor, 0.08);
        const accentLine = hexToRgba(primaryColor, 0.30);
        styleTag.textContent = `
            /* ─── Luxury PDF stylesheet ───────────────────────────── */
            .submission-document, .submission-document * {
                font-family: 'Inter', 'Sora', system-ui, -apple-system, sans-serif;
                -webkit-font-smoothing: antialiased;
                color: #1c1f22 !important;
                background-color: transparent !important;
                box-shadow: none !important;
                backdrop-filter: none !important;
                letter-spacing: 0;
            }
            .submission-document {
                background: #ffffff !important;
                line-height: 1.55;
            }

            /* Reveal print-only fallbacks (static labels that replace
               editable inputs) inside the PDF rasterizer, since
               html2canvas does not match @media print. */
            .print-only { display: revert !important; }

            /* Inputs & textareas → static text */
            .sub-pdf-text, .sub-pdf-textarea {
                display: block;
                color: #1c1f22 !important;
                background: transparent !important;
                border: none !important;
                padding: 2px 0 !important;
                font: inherit;
            }
            .sub-pdf-textarea {
                white-space: normal !important;
                word-break: normal !important;
                line-height: 1.6 !important;
                padding: 0 !important;
                min-height: 0 !important;
                max-height: none !important;
                height: auto !important;
                overflow: visible !important;
            }
            .sub-pdf-paragraph {
                font-size: 10.5pt;
                line-height: 1.6 !important;
                margin: 0 0 9pt 0 !important;
                color: #2a2f33 !important;
                white-space: pre-wrap !important;
                word-break: break-word !important;
                page-break-inside: avoid;
            }

            /* Display typography (headings, labels, accents) */
            .submission-document .sub-doc-input--company-hero,
            .submission-document .sub-doc-input--company {
                font-family: 'Cormorant Garamond', 'Instrument Serif', Georgia, serif !important;
                font-weight: 600 !important;
                letter-spacing: 0.01em !important;
                font-size: 22pt !important;
                color: #1c1f22 !important;
            }
            .submission-document .sub-doc-meta-title,
            .submission-document .sub-doc-type-script {
                font-family: 'Cormorant Garamond', 'Instrument Serif', Georgia, serif !important;
                font-weight: 500 !important;
                font-style: italic;
                color: ${accent} !important;
                font-size: 26pt !important;
                letter-spacing: 0.005em !important;
            }
            .submission-document .sub-doc-section-label,
            .submission-document .sub-section-eyebrow,
            .submission-document .sub-doc-notes-label,
            .submission-document .sub-doc-party-eyebrow {
                font-family: 'Inter', sans-serif !important;
                font-weight: 700 !important;
                font-size: 8.5pt !important;
                text-transform: uppercase !important;
                letter-spacing: 0.22em !important;
                color: ${accent} !important;
                margin: 0 0 10pt 0 !important;
                padding-bottom: 6pt !important;
                border-bottom: 1px solid ${accentLine} !important;
                display: block;
            }
            .submission-document .sub-doc-notes-label {
                border-bottom: 1px solid ${accentLine} !important;
            }
            .submission-document .submission-quote-badge,
            .submission-document .sub-section-label {
                font-family: 'Inter', sans-serif !important;
                color: ${accent} !important;
                background: ${accentSoft} !important;
                border: 1px solid ${accentLine} !important;
                font-weight: 700 !important;
                letter-spacing: 0.12em !important;
            }

            /* Document chrome */
            .submission-document .sub-doc-header,
            .submission-document .sub-doc-parties,
            .submission-document .sub-doc-footer {
                border-color: ${hexToRgba("#1c1f22", 0.10)} !important;
            }
            .submission-document .sub-doc-title-divider {
                background: linear-gradient(90deg, ${accent} 0%, ${accent} 30%, ${hexToRgba("#1c1f22", 0.12)} 30%, ${hexToRgba("#1c1f22", 0.12)} 100%) !important;
                height: 2px !important;
                opacity: 1 !important;
            }
            .submission-document .sub-doc-rbq,
            .submission-document .sub-doc-footer-signature p {
                color: #5a6066 !important;
                font-size: 9pt !important;
            }
            .submission-document .sub-signature-line {
                background: #1c1f22 !important;
                height: 1px !important;
                opacity: 0.6;
            }

            /* Schedule / descriptif */
            .submission-document .sub-doc-schedule-section {
                margin: 0 0 12pt 0 !important;
                padding: 14pt 16pt !important;
                border: 1px solid ${hexToRgba("#1c1f22", 0.08)} !important;
                border-radius: 10pt !important;
                background: linear-gradient(180deg, rgba(255, 255, 255, 0.98) 0%, #fcfaf5 100%) !important;
            }
            .submission-document .sub-doc-schedule-grid {
                grid-template-columns: minmax(118pt, 144pt) 1fr !important;
                gap: 12pt !important;
            }
            .submission-document .sub-doc-schedule-duration,
            .submission-document .sub-doc-schedule-detail {
                gap: 4pt !important;
            }
            .submission-document .sub-doc-schedule-sublabel {
                font-size: 7pt !important;
                letter-spacing: 0.16em !important;
            }
            .submission-document .sub-doc-input--duration,
            .submission-document .sub-doc-schedule-duration .sub-pdf-text {
                font-size: 10pt !important;
                font-weight: 600 !important;
            }
            .submission-document .sub-doc-schedule-day-group {
                margin: 0 0 8pt 0 !important;
                padding-bottom: 8pt !important;
                border-bottom: 1px solid ${hexToRgba("#1c1f22", 0.08)} !important;
                break-inside: avoid;
                page-break-inside: avoid;
            }
            .submission-document .sub-doc-schedule-day-group:last-child {
                margin-bottom: 0 !important;
                padding-bottom: 0 !important;
                border-bottom: none !important;
            }
            .submission-document .sub-doc-schedule-day-group .sub-pdf-paragraph {
                margin: 0 0 5pt 0 !important;
                font-size: 9.4pt !important;
                line-height: 1.45 !important;
                color: #2a2f33 !important;
            }
            .submission-document .sub-doc-schedule-day-group .sub-pdf-paragraph:first-child {
                font-family: 'Inter', sans-serif !important;
                font-size: 9.5pt !important;
                font-weight: 700 !important;
                color: #1c1f22 !important;
            }
            .submission-document .sub-gantt-section {
                margin-top: 10pt !important;
                padding: 10pt !important;
                border-radius: 8pt !important;
            }
            .submission-document .sub-gantt-row {
                grid-template-columns: 110pt 1fr 48pt !important;
                gap: 8pt !important;
            }
            .submission-document .sub-gantt-row-label,
            .submission-document .sub-gantt-row-range,
            .submission-document .sub-gantt-row-days {
                font-size: 8pt !important;
            }

            /* Pricing table */
            .submission-document .sub-doc-table-wrapper {
                /* Force fixed column widths so long unit-price ranges
                   (e.g. "entre 2 459,50 $ et 2 824,00 $") don't bleed
                   into the total column. */
                overflow: visible !important;
            }
            .submission-document .sub-table {
                font-size: 9.5pt !important;
                table-layout: fixed !important;
                width: 100% !important;
                border-collapse: collapse !important;
            }
            .submission-document .sub-th--desc { width: 42% !important; }
            .submission-document .sub-th--qty { width: 8% !important; }
            .submission-document .sub-th--unit { width: 10% !important; }
            .submission-document .sub-th--price { width: 20% !important; }
            .submission-document .sub-th--total { width: 20% !important; }
            .submission-document .sub-line-range,
            .submission-document .sub-line-total-range {
                font-size: 8.5pt !important;
                white-space: normal !important;
                word-break: keep-all !important;
                overflow-wrap: anywhere !important;
                display: inline-block !important;
                line-height: 1.35 !important;
            }
            .submission-document .sub-cell,
            .submission-document .sub-cell--desc,
            .submission-document .sub-cell--price,
            .submission-document .sub-cell--total,
            .submission-document .sub-cell--unit {
                white-space: normal !important;
                word-break: break-word !important;
                overflow-wrap: anywhere !important;
                vertical-align: top !important;
                line-height: 1.45 !important;
            }
            .submission-document .sub-cell--total,
            .submission-document .sub-cell--price,
            .submission-document .sub-cell--qty,
            .submission-document .sub-subtotal-value,
            .submission-document .sub-total-value {
                text-align: right !important;
                font-variant-numeric: tabular-nums !important;
            }
            .submission-document .sub-th {
                font-family: 'Inter', sans-serif !important;
                font-weight: 700 !important;
                font-size: 7.5pt !important;
                letter-spacing: 0.14em !important;
                text-transform: uppercase !important;
                color: #5a6066 !important;
                padding: 8pt 6pt !important;
            }
            .submission-document .sub-table-head-row {
                border-bottom: 1.5px solid ${accent} !important;
            }
            .submission-document .sub-line-row {
                border-bottom: 1px solid ${hexToRgba("#1c1f22", 0.06)} !important;
            }
            .submission-document .sub-cell {
                padding: 6pt 6pt !important;
            }
            .submission-document .sub-section-label {
                font-size: 8pt !important;
                padding: 4pt 8pt !important;
                border-radius: 3px !important;
            }
            .submission-document .sub-total-row {
                border-top: 1px solid ${hexToRgba("#1c1f22", 0.10)} !important;
            }
            .submission-document .sub-total-row--grand {
                border-top: 2px solid ${accent} !important;
            }
            .submission-document .sub-total-value--grand,
            .submission-document .sub-scenario-total-value {
                font-family: 'Cormorant Garamond', serif !important;
                font-weight: 700 !important;
                font-size: 16pt !important;
                color: ${accent} !important;
                letter-spacing: 0.005em !important;
            }
            .submission-document .sub-total-row--hint td {
                font-style: italic;
                color: #6a7076 !important;
                font-size: 8pt !important;
            }

            /* Photos – respect chaque photo dans ses proportions naturelles
               (pas de crop, pas d'étirement). Deux rangées flex :
               • rangée 1 : Avant + Après (50/50 en largeur, hauteur libre)
               • rangée 2 : Plan 1 / 2 / 3 (33/33/33 en largeur, hauteur libre)
               Chaque <img> garde son ratio via width:100% + height:auto. */
            .submission-document .sub-photos-section {
                page-break-inside: avoid;
            }
            .submission-document .sub-photos-montage {
                display: flex !important;
                flex-direction: column !important;
                gap: 8px !important;
                width: 100% !important;
                /* Annule le grid 6-cols du live editor */
                grid-template-columns: none !important;
                grid-template-rows: none !important;
                grid-template-areas: none !important;
            }
            /* On crée deux "rangées" virtuelles via order + un wrap flex
               sur le conteneur. Chaque slot devient un flex-item dont la
               base est calculée par classe. */
            .submission-document .sub-photos-montage {
                flex-direction: row !important;
                flex-wrap: wrap !important;
                align-items: flex-start !important;
            }
            .submission-document .sub-photo-slot {
                box-sizing: border-box !important;
                background: #ffffff !important;
                border: 1px solid ${hexToRgba("#1c1f22", 0.08)} !important;
                border-radius: 4px !important;
                overflow: hidden !important;
                padding: 0 !important;
                position: relative !important;
                /* IMPORTANT : hauteur dictée par l'image, pas l'inverse */
                height: auto !important;
                min-height: 0 !important;
                max-height: none !important;
                grid-column: auto !important;
                grid-row: auto !important;
                grid-area: auto !important;
            }
            /* Largeurs (en tenant compte du gap de 8px) */
            .submission-document .sub-photo-slot--avant,
            .submission-document .sub-photo-slot--apres {
                flex: 0 0 calc(25% - 6px) !important;
                max-width: calc(25% - 6px) !important;
                order: 1 !important;
            }
            .submission-document .sub-photo-slot--plan1,
            .submission-document .sub-photo-slot--plan2,
            .submission-document .sub-photo-slot--plan3 {
                flex: 0 0 calc(33.333% - 6px) !important;
                max-width: calc(33.333% - 6px) !important;
                order: 2 !important;
            }
            .submission-document .sub-photo-img {
                display: block !important;
                width: 100% !important;
                height: auto !important;
                max-height: 95mm !important;
                object-fit: contain !important;
                object-position: center center !important;
            }

            /* Scenarios cards */
            .submission-document .sub-scenarios-section,
            .submission-document .sub-scenario-card {
                background: #ffffff !important;
                border: 1px solid ${accentLine} !important;
                border-radius: 6px !important;
                page-break-inside: avoid;
                break-inside: avoid;
            }
            .submission-document .sub-scenario-card {
                padding: 10pt 12pt !important;
            }
            .submission-document .sub-scenario-line,
            .submission-document .sub-scenario-line--grand {
                font-variant-numeric: tabular-nums;
            }
            .submission-document .sub-scenario-title,
            .submission-document .sub-scenario-line--grand,
            .submission-document .sub-material-category {
                color: ${accent} !important;
            }

            /* Option breakdown — per-line all-options view */
            .submission-document .sub-scenarios-guidance {
                font-size: 9pt !important;
                color: #4a5258 !important;
                margin: 0 0 10pt 0 !important;
                font-style: italic !important;
            }
            .submission-document .sub-option-breakdowns {
                display: flex !important;
                flex-direction: column !important;
                gap: 12pt !important;
            }
            .submission-document .sub-option-breakdown-card {
                background: #ffffff !important;
                border: 1px solid ${hexToRgba(accent, 0.35)} !important;
                border-radius: 6px !important;
                padding: 10pt 12pt !important;
                page-break-inside: avoid;
                break-inside: avoid;
            }
            .submission-document .sub-option-breakdown-header {
                display: flex !important;
                justify-content: space-between !important;
                align-items: baseline !important;
                gap: 10pt !important;
                padding-bottom: 6pt !important;
                margin-bottom: 8pt !important;
                border-bottom: 1px solid ${accentLine} !important;
            }
            .submission-document .sub-option-breakdown-title {
                font-weight: 700 !important;
                font-size: 10pt !important;
                color: #1c1f22 !important;
            }
            .submission-document .sub-option-breakdown-meta {
                font-size: 8pt !important;
                color: #6a7178 !important;
                font-variant-numeric: tabular-nums !important;
            }
            .submission-document .sub-option-breakdown-grid {
                display: grid !important;
                grid-template-columns: repeat(auto-fit, minmax(45mm, 1fr)) !important;
                gap: 6pt !important;
            }
            .submission-document .sub-option-pill {
                display: flex !important;
                flex-direction: column !important;
                gap: 4pt !important;
                padding: 8pt 24pt 10pt 10pt !important;
                border-radius: 5px !important;
                border: 1px solid ${hexToRgba("#1c1f22", 0.12)} !important;
                background: #ffffff !important;
                color: #1c1f22 !important;
                position: relative !important;
                page-break-inside: avoid;
                break-inside: avoid;
            }
            .submission-document .sub-option-pill--selected {
                /* Client picks the option themselves on the printed PDF — keep
                   neutral styling, no pre-selected highlight. */
                background: #ffffff !important;
                border-color: ${hexToRgba("#1c1f22", 0.12)} !important;
                box-shadow: none !important;
            }
            .submission-document .sub-option-pill-selection-box {
                position: absolute !important;
                top: 8pt !important;
                right: 10pt !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                width: 12pt !important;
                height: 12pt !important;
                min-width: 12pt !important;
                border: 1.2pt solid ${accent} !important;
                border-radius: 2pt !important;
                background: #ffffff !important;
                box-sizing: border-box !important;
            }
            .submission-document .sub-option-pill-selection-check {
                color: ${accent} !important;
                font-size: 8pt !important;
                font-weight: 700 !important;
                line-height: 1 !important;
            }
            .submission-document .sub-material-card-head {
                display: flex !important;
                align-items: flex-start !important;
                gap: 8pt !important;
            }
            .submission-document .sub-material-card-head > :first-child {
                flex: 1 1 auto !important;
                min-width: 0 !important;
            }
            .submission-document .sub-material-print-checkbox {
                display: inline-block !important;
                width: 12pt !important;
                height: 12pt !important;
                min-width: 12pt !important;
                border: 1.2pt solid ${accent} !important;
                border-radius: 2pt !important;
                font-size: 0 !important;
                line-height: 0 !important;
                background: #ffffff !important;
                box-sizing: border-box !important;
                flex-shrink: 0 !important;
            }
            .submission-document .sub-option-pill-row {
                display: flex !important;
                justify-content: space-between !important;
                align-items: baseline !important;
                gap: 8pt !important;
            }
            .submission-document .sub-option-pill-row--head {
                align-items: center !important;
            }
            .submission-document .sub-option-pill-num {
                font-family: 'Inter', sans-serif !important;
                font-size: 7.5pt !important;
                font-weight: 700 !important;
                letter-spacing: 0.14em !important;
                text-transform: uppercase !important;
                color: ${accent} !important;
            }
            .submission-document .sub-option-pill-check {
                color: ${accent} !important;
                font-size: 9pt !important;
                font-weight: 700 !important;
            }
            .submission-document .sub-option-pill-label {
                font-size: 9pt !important;
                font-weight: 600 !important;
                color: #1c1f22 !important;
                margin: 0 0 3pt 0 !important;
                line-height: 1.35 !important;
            }
            .submission-document .sub-option-pill-key {
                font-size: 7pt !important;
                color: #6a7178 !important;
                text-transform: uppercase !important;
                letter-spacing: 0.06em !important;
            }
            .submission-document .sub-option-pill-val {
                font-size: 8.5pt !important;
                color: #1c1f22 !important;
                font-variant-numeric: tabular-nums !important;
                font-weight: 500 !important;
            }
            .submission-document .sub-option-pill-row--grand {
                margin-top: 4pt !important;
                padding-top: 5pt !important;
                border-top: 1px dashed ${hexToRgba(accent, 0.45)} !important;
            }
            .submission-document .sub-option-pill-grand {
                font-family: 'Cormorant Garamond', serif !important;
                font-size: 13pt !important;
                font-weight: 700 !important;
                color: ${accent} !important;
                font-variant-numeric: tabular-nums !important;
            }
            .submission-document .sub-option-pill-tags {
                display: flex !important;
                flex-wrap: wrap !important;
                gap: 4pt !important;
                margin-top: 2pt !important;
            }
            .submission-document .sub-option-pill-tag {
                font-size: 6.5pt !important;
                font-weight: 600 !important;
                letter-spacing: 0.06em !important;
                text-transform: uppercase !important;
                padding: 1pt 6pt !important;
                border-radius: 9999px !important;
                background: ${hexToRgba(accent, 0.12)} !important;
                color: ${accent} !important;
                border: 1px solid ${hexToRgba(accent, 0.45)} !important;
            }

            /* Materials cards */
            .submission-document .sub-material-card {
                border: 1px solid ${hexToRgba("#1c1f22", 0.10)} !important;
                border-radius: 6px !important;
                background: #ffffff !important;
                page-break-inside: avoid;
                break-inside: avoid;
            }
            .submission-document .sub-material-thumb {
                width: 100% !important;
                height: 38mm !important;
                min-height: 38mm !important;
                max-height: 38mm !important;
                background: #fafafa !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                overflow: hidden !important;
                border-bottom: 1px solid ${hexToRgba("#1c1f22", 0.06)} !important;
                position: relative !important;
                box-sizing: border-box !important;
            }
            .submission-document .sub-material-img {
                width: auto !important;
                height: auto !important;
                max-width: 100% !important;
                max-height: 38mm !important;
                object-fit: contain !important;
                object-position: center center !important;
                background: transparent !important;
                display: block !important;
                margin: 0 auto !important;
            }
            .submission-document .sub-material-info {
                padding: 8pt 10pt 10pt !important;
            }
            .submission-document .sub-material-category {
                font-size: 7.5pt !important;
                letter-spacing: 0.14em !important;
                margin: 0 0 3pt 0 !important;
            }
            .submission-document .sub-material-desc {
                font-size: 9pt !important;
                line-height: 1.4 !important;
                color: #1c1f22 !important;
                margin: 0 0 3pt 0 !important;
            }
            .submission-document .sub-material-price {
                font-size: 9.5pt !important;
                font-weight: 700 !important;
                color: ${accent} !important;
                margin: 0 !important;
                font-variant-numeric: tabular-nums;
            }
            .submission-document .sub-materials-trade-group {
                page-break-inside: avoid;
                break-inside: avoid;
                margin-bottom: 12pt !important;
            }
            .submission-document .sub-materials-trade-header {
                font-family: 'Inter', sans-serif !important;
                font-weight: 700 !important;
                font-size: 8pt !important;
                letter-spacing: 0.18em !important;
                text-transform: uppercase !important;
                color: ${accent} !important;
                border-bottom: 1px solid ${accentLine} !important;
                padding-bottom: 4pt !important;
                margin: 0 0 8pt 0 !important;
            }
            .submission-document .sub-materials-grid {
                display: grid !important;
                grid-template-columns: repeat(3, 1fr) !important;
                gap: 8pt !important;
            }

            /* Logo / decorative banners */
            .submission-document .sub-doc-logo-placeholder {
                background: ${accentSoft} !important;
                color: ${accent} !important;
                border: 1px solid ${hexToRgba(accent, 0.4)} !important;
            }

            /* Clauses */
            .submission-document .sub-clause-block {
                border: 1px solid ${hexToRgba("#1c1f22", 0.08)} !important;
                background: ${hexToRgba(accent, 0.02)} !important;
                border-left: 3px solid ${accent} !important;
                padding: 14pt 16pt !important;
                border-radius: 4px !important;
                margin: 0 !important;
                page-break-inside: avoid;
            }
            .submission-document .sub-clause-title {
                font-family: 'Inter', sans-serif !important;
                font-weight: 700 !important;
                font-size: 8pt !important;
                text-transform: uppercase !important;
                letter-spacing: 0.18em !important;
                color: ${accent} !important;
                margin: 0 0 8pt 0 !important;
            }
            .submission-document .sub-clause-heading {
                font-family: 'Cormorant Garamond', serif !important;
                font-style: italic !important;
                font-weight: 600 !important;
                font-size: 12pt !important;
                color: #1c1f22 !important;
                margin: 0 0 8pt 0 !important;
            }
            .submission-document .sub-clause-body,
            .submission-document .sub-clause-list {
                font-size: 10pt !important;
                line-height: 1.6 !important;
                color: #2a2f33 !important;
                margin: 0 0 6pt 0 !important;
            }
            .submission-document .sub-clause-list { padding-left: 18pt !important; }

            /* Price options block — keep all options visible with proper layout */
            .submission-document .sub-line-options-row > td {
                padding: 0 !important;
                background: ${hexToRgba(accent, 0.04)} !important;
                border-top: 1px solid ${accentLine} !important;
            }
            .submission-document .sub-line-options-cell {
                padding: 6pt 10pt 8pt 14pt !important;
            }
            .submission-document .sub-line-options {
                display: flex !important;
                flex-direction: column !important;
                gap: 3pt !important;
            }
            .submission-document .sub-line-options-eyebrow {
                font-family: 'Inter', sans-serif !important;
                font-size: 7pt !important;
                font-weight: 700 !important;
                letter-spacing: 0.16em !important;
                text-transform: uppercase !important;
                color: ${accent} !important;
                margin: 0 0 3pt 0 !important;
            }
            .submission-document .sub-price-option {
                display: grid !important;
                grid-template-columns: 14pt 60pt 1fr 70pt 80pt !important;
                column-gap: 8pt !important;
                align-items: center !important;
                padding: 3pt 4pt !important;
                border: 1px solid transparent !important;
                border-radius: 3pt !important;
                background: #ffffff !important;
                font-size: 9pt !important;
                line-height: 1.35 !important;
                color: #1c1f22 !important;
            }
            .submission-document .sub-price-option--selected {
                /* Client picks the option themselves on the printed PDF — no
                   pre-selected highlight, just a checkbox in front of each. */
                background: #ffffff !important;
                border-color: transparent !important;
            }
            .submission-document .sub-price-option-print-checkbox {
                display: inline-block !important;
                width: 12pt !important;
                height: 12pt !important;
                border: 1.2pt solid ${accent} !important;
                border-radius: 2pt !important;
                font-size: 0 !important;
                line-height: 0 !important;
                background: #ffffff !important;
            }
            .submission-document .sub-price-option-num {
                font-family: 'Inter', sans-serif !important;
                font-size: 8pt !important;
                font-weight: 700 !important;
                letter-spacing: 0.10em !important;
                text-transform: uppercase !important;
                color: ${accent} !important;
                white-space: nowrap !important;
            }
            .submission-document .sub-price-option-label {
                font-size: 9pt !important;
                color: #1c1f22 !important;
                text-align: left !important;
                white-space: normal !important;
                overflow-wrap: anywhere !important;
            }
            .submission-document .sub-price-option-price {
                font-size: 9pt !important;
                font-weight: 600 !important;
                text-align: right !important;
                font-variant-numeric: tabular-nums !important;
                white-space: nowrap !important;
            }
            .submission-document .sub-price-option-total {
                font-size: 9pt !important;
                font-weight: 700 !important;
                color: ${accent} !important;
                text-align: right !important;
                font-variant-numeric: tabular-nums !important;
                white-space: nowrap !important;
                min-width: 0 !important;
            }

            /* Hide live-only UI */
            .submission-document .sub-add-row,
            .submission-document .sub-add-btn,
            .submission-document .sub-remove-btn,
            .submission-document .sub-cell--actions,
            .submission-document .sub-th--actions {
                display: none !important;
            }

            /* ─── Page 1 composite (banner+logo + cover hero + letterhead) ───
               Page 1 is fully reserved for branding & identification.
               Descriptif is forced onto page 2 via __forcePageAfter. */
            .sub-pdf-firstpage { display: block; background: #ffffff; }
            /* Compact banner so logo is visible without dominating page 1 */
            .sub-pdf-firstpage .sub-doc-banner {
                height: 132px !important;
                margin: 0 0 12px !important;
                page-break-after: auto !important;
                break-after: auto !important;
            }
            .sub-pdf-firstpage .sub-doc-logo-zone {
                width: 280px !important;
                height: 118px !important;
                max-height: 118px !important;
                margin: 0 auto !important;
            }
            /* html2canvas ignores object-fit:contain on <img>, so the logo
               gets stretched to its CSS box. Reset width/height to auto so
               the rasterizer renders the image at its natural aspect
               ratio, capped by max dimensions matching the app. */
            .sub-pdf-firstpage .sub-doc-logo-img {
                width: auto !important;
                height: auto !important;
                max-height: 108px !important;
                max-width: 260px !important;
                margin: 0 auto !important;
                display: block !important;
                object-fit: contain !important;
            }
            /* Cover hero: tall enough that the photo keeps a natural
               proportion (no horizontal stretching), strong overlay on the
               left so the title/stats stay perfectly legible. */
            .sub-pdf-firstpage .sub-cover-page {
                min-height: 292px !important;
                margin: 0 0 14px !important;
                box-shadow: 0 12px 24px rgba(15, 23, 42, 0.16) !important;
                border-radius: 14px !important;
                page-break-after: auto !important;
                break-after: auto !important;
                overflow: hidden !important;
                background: #0f172a !important;
            }
            /* Photo on the cover: keep its NATURAL aspect ratio. The hero
               area itself sits on a dark navy backdrop, so any letterboxed
               margins blend seamlessly with the gradient overlay. */
            .sub-pdf-firstpage .sub-cover-image-wrap {
                background: #0f172a !important;
            }
            .sub-pdf-firstpage .sub-cover-image {
                width: 100% !important;
                height: 100% !important;
                object-fit: contain !important;
                object-position: center !important;
                background-color: #0f172a !important;
            }
            /* When the runtime swap replaces the <img> with a <div> that
               carries the photo as a background-image, do NOT clobber its
               background-image with the navy fallback. */
            .sub-pdf-firstpage .sub-cover-image--bg {
                background-color: #0f172a !important;
                background-size: cover !important;
                background-position: center center !important;
                background-repeat: no-repeat !important;
            }
            .sub-pdf-firstpage .sub-cover-overlay {
                background: linear-gradient(95deg,
                    rgba(15, 23, 42, 0.90) 0%,
                    rgba(15, 23, 42, 0.72) 45%,
                    rgba(15, 23, 42, 0.55) 100%) !important;
            }
            .sub-pdf-firstpage .sub-cover-content {
                min-height: 292px !important;
                padding: 24px 28px 22px !important;
                max-width: 62% !important;
                color: #ffffff !important;
            }
            .sub-pdf-firstpage .sub-cover-eyebrow {
                margin-bottom: 8px !important;
                font-size: 0.62rem !important;
                letter-spacing: 0.22em !important;
                text-shadow: 0 1px 6px rgba(0, 0, 0, 0.45) !important;
            }
            .sub-pdf-firstpage .sub-cover-project {
                font-size: 1.78rem !important;
                margin: 0 0 8px !important;
                line-height: 1.04 !important;
                color: #ffffff !important;
                text-shadow: 0 2px 12px rgba(0,0,0,0.45) !important;
            }
            .sub-pdf-firstpage .sub-cover-client {
                font-size: 0.82rem !important;
                margin: 0 0 14px !important;
                color: #ffffff !important;
                text-shadow: 0 1px 8px rgba(0, 0, 0, 0.45) !important;
            }
            .sub-pdf-firstpage .sub-cover-stats {
                padding-top: 10px !important;
                gap: 16px !important;
                margin-top: 2px !important;
                border-top: 1px solid rgba(255, 255, 255, 0.30) !important;
            }
            .sub-pdf-firstpage .sub-cover-stat-label,
            .sub-pdf-firstpage .sub-cover-stat-sub {
                color: #ffffff !important;
                font-weight: 600 !important;
                text-shadow: 0 1px 6px rgba(0, 0, 0, 0.55) !important;
            }
            .sub-pdf-firstpage .sub-cover-stat-num {
                color: #ffffff !important;
                font-size: 1.12rem !important;
                text-shadow: 0 1px 8px rgba(0, 0, 0, 0.55) !important;
            }
            .sub-pdf-firstpage .sub-cover-stat--value .sub-cover-stat-num { font-size: 1.36rem !important; }
            .sub-pdf-firstpage .sub-cover-stat-num--date { font-size: 0.9rem !important; }
            .sub-pdf-firstpage .sub-cover-contractor {
                margin: 12px 0 0 !important;
                font-size: 0.68rem !important;
                padding-top: 10px !important;
                border-top: 1px solid rgba(255, 255, 255, 0.18) !important;
                color: #ffffff !important;
                text-shadow: 0 1px 6px rgba(0, 0, 0, 0.5) !important;
            }
            .sub-pdf-firstpage .sub-cover-rbq { color: rgba(255, 255, 255, 0.85) !important; }
            /* Final safety net: every text node inside the PDF cover hero
               is forced to pure white. This catches the bold values
               (the strong client name, the strong contractor name) that
               otherwise inherit the document's dark body color, as well as
               the gold "project value" stat which can render with
               insufficient contrast on top of bright photo regions. */
            .sub-pdf-firstpage .sub-cover-page,
            .sub-pdf-firstpage .sub-cover-page * {
                color: #ffffff !important;
                -webkit-text-fill-color: #ffffff !important;
            }
            .sub-pdf-firstpage .sub-cover-page strong,
            .sub-pdf-firstpage .sub-cover-page b {
                color: #ffffff !important;
                -webkit-text-fill-color: #ffffff !important;
                font-weight: 700 !important;
                text-shadow: 0 1px 8px rgba(0, 0, 0, 0.6) !important;
            }
            /* Letterhead - clean, breathable */
            .sub-pdf-firstpage .sub-doc-header {
                margin: 0 !important;
                padding: 12px 24px 14px !important;
                gap: 12px !important;
                border-bottom: none !important;
                border-top: 1px solid ${hexToRgba("#1c1f22", 0.10)} !important;
            }
            .sub-pdf-firstpage .sub-doc-header-left,
            .sub-pdf-firstpage .sub-doc-header-right {
                padding: 14px 16px !important;
                border-radius: 18px !important;
            }
            .sub-pdf-firstpage .sub-doc-info-table { font-size: 0.72rem !important; }
            .sub-pdf-firstpage .sub-doc-info-table td { padding: 2px 4px 2px 0 !important; }
            .sub-pdf-firstpage .sub-info-spacer td { height: 4px !important; }
            .sub-pdf-firstpage .sub-doc-input--contact { font-size: 0.72rem !important; padding: 1px 0 !important; }
            .sub-pdf-firstpage .sub-doc-contact-block { gap: 4px !important; }
            .sub-pdf-firstpage .sub-review-qr {
                padding: 7px 9px !important;
                margin-top: 6px !important;
                gap: 8px !important;
                border-radius: 10px !important;
            }
            .sub-pdf-firstpage .sub-review-qr-image { width: 66px !important; height: 66px !important; padding: 4px !important; }
            .sub-pdf-firstpage .sub-review-qr-title { font-size: 0.82rem !important; }
            .sub-pdf-firstpage .sub-review-qr-stars { font-size: 0.72rem !important; }
            .sub-pdf-firstpage .sub-review-qr-hint { font-size: 0.62rem !important; line-height: 1.24 !important; }
            .sub-pdf-firstpage .sub-review-qr-incentive {
                padding: 6px 9px !important;
                margin-top: 5px !important;
                font-size: 0.68rem !important;
                line-height: 1.22 !important;
                gap: 7px !important;
            }
            .sub-pdf-firstpage .sub-review-qr-incentive-icon { font-size: 1rem !important; }
            .sub-pdf-firstpage .sub-review-qr-incentive-amount {
                font-size: 1rem !important;
                padding: 1px 7px !important;
            }
        `;
        stage.appendChild(styleTag);
        stage.appendChild(clone);
        document.body.appendChild(stage);

        try {
            /* Wait for webfonts but never longer than 1.5s — a single
               unresolved @font-face request used to block the whole
               export indefinitely. */
            try {
                if (document.fonts && document.fonts.ready) {
                    await Promise.race([
                        document.fonts.ready,
                        new Promise((resolve) => setTimeout(resolve, 1500))
                    ]);
                }
            } catch (_e) {}

            /* External images (Home Depot, Wayfair, etc.) usually don't send
               CORS headers, which makes html2canvas paint them as blank white
               rectangles. Re-point each cross-origin <img> to our backend
               proxy (which DOES send CORS headers) and force crossOrigin
               on the element so the browser fetches with credentials="omit"
               and the canvas tainting check passes. We then wait for each
               img to (re)load before rasterising. */
            const isCrossOrigin = (src) => {
                if (!src) return false;
                if (/^data:|^blob:/i.test(src)) return false;
                try {
                    const u = new URL(src, window.location.href);
                    return u.origin !== window.location.origin;
                } catch (_e) { return false; }
            };
            const proxyUrlFor = (rawUrl) => {
                const base = String(apiBaseUrl || "").replace(/\/$/, "");
                const path = `/api/ai/product-image-proxy?url=${encodeURIComponent(rawUrl)}`;
                return base ? `${base}${path}` : path;
            };
            const externalImgs = Array.from(clone.querySelectorAll("img")).filter((img) => {
                const src = img.getAttribute("src") || img.src || "";
                return isCrossOrigin(src) && !src.includes("/api/ai/product-image-proxy");
            });
            externalImgs.forEach((img) => {
                const original = img.getAttribute("src") || img.src || "";
                if (!original) return;
                /* Set crossOrigin BEFORE swapping the src so the browser
                   fetches without credentials and accepts the CORS response. */
                img.crossOrigin = "anonymous";
                img.setAttribute("crossorigin", "anonymous");
                img.setAttribute("src", proxyUrlFor(original));
            });

            const imgs = Array.from(clone.querySelectorAll("img"));
            /* Hard cap on the image-preload phase: each image is given a
               short individual timeout AND the whole preload is bounded by
               a global ceiling. Without this, a single hung CORS request
               (e.g. when the backend proxy is briefly unreachable) used
               to freeze the whole PDF export for 30+ seconds. */
            const PER_IMAGE_TIMEOUT_MS = 800;
            const GLOBAL_PRELOAD_TIMEOUT_MS = 2500;
            await Promise.race([
                Promise.all(imgs.map((img) => {
                    if (img.complete && img.naturalWidth > 0) return Promise.resolve();
                    return new Promise((resolve) => {
                        const done = () => resolve();
                        img.addEventListener("load", done, { once: true });
                        img.addEventListener("error", done, { once: true });
                        setTimeout(done, PER_IMAGE_TIMEOUT_MS);
                    });
                })),
                new Promise((resolve) => setTimeout(resolve, GLOBAL_PRELOAD_TIMEOUT_MS))
            ]);

            const [{ default: html2canvas }, jspdfMod] = await Promise.all([
                import("html2canvas"),
                import("jspdf")
            ]);
            const JsPDF = jspdfMod.jsPDF || jspdfMod.default || jspdfMod;

            /* ── Per-block pagination ──────────────────────────────
               Render each logical block to its own canvas, then place
               them into A4 pages with consistent margins, never breaking
               a single block across page boundaries (unless that block
               is taller than a full printable page — only then do we
               slice as a last resort). */
            const pdf = new JsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
            const pageWmm = pdf.internal.pageSize.getWidth();
            const pageHmm = pdf.internal.pageSize.getHeight();
            const marginTopMm = 16;
            const marginSideMm = 14;
            const marginBottomMm = 16;
            const printWmm = pageWmm - marginSideMm * 2;
            const printHmm = pageHmm - marginTopMm - marginBottomMm;
            const pageBottomMm = marginTopMm + printHmm;
            const blockGapMm = 4;
            let yMm = marginTopMm;
            let pageIndex = 0;

            const drawHairline = () => {
                /* Subtle gold hairline at the very top of the FIRST page only.
                   On continuation pages a hairline mid-table looks like a row
                   separator and confuses the reader. */
                if (pageIndex !== 0) return;
                pdf.setDrawColor(accent);
                pdf.setLineWidth(0.6);
                pdf.line(marginSideMm, marginTopMm - 6, marginSideMm + printWmm, marginTopMm - 6);
                pdf.setLineWidth(0.2);
            };
            const drawFooter = () => {
                /* Page number bottom-right + brand bottom-left */
                pdf.setFontSize(7);
                pdf.setTextColor(120, 120, 120);
                const fy = pageHmm - 6;
                const safeQ = String(quoteNumber || "");
                pdf.text(safeQ, marginSideMm, fy);
                pdf.text(String(pageIndex + 1), marginSideMm + printWmm, fy, { align: "right" });
            };
            drawHairline();

            const blockNodes = collectPdfBlocks(clone);

            const placeImage = (dataUrl, hMm, wMm = printWmm, xMm = marginSideMm) => {
                if (yMm + hMm > pageBottomMm + 0.2) {
                    drawFooter();
                    pdf.addPage();
                    pageIndex += 1;
                    yMm = marginTopMm;
                    drawHairline();
                }
                pdf.addImage(dataUrl, "JPEG", xMm, yMm, wMm, hMm, undefined, "FAST");
                yMm += hMm;
            };

            for (const node of blockNodes) {
                if (!node || !node.isConnected) continue;

                if (node.__preferFreshPage && yMm > marginTopMm + 4) {
                    drawFooter();
                    pdf.addPage();
                    pageIndex += 1;
                    yMm = marginTopMm;
                    drawHairline();
                }

                /* Pre-measure safe break points (row bottoms, paragraph
                   bottoms, photo-slot bottoms) BEFORE we rasterise. If the
                   block ends up taller than a page, we'll slice at these
                   measured Y positions so we never cut a row of text in
                   half. Coordinates are clone CSS px → multiply by scale
                   for canvas pixels. SCALE=1.5 cuts the canvas pixel area
                   by ~44% vs SCALE=2 — that is the single biggest lever
                   on export speed/main-thread blocking, and the visual
                   difference at A4 print size is imperceptible. */
                const SCALE = 1.5;
                const baseRect = node.getBoundingClientRect();
                /* Strong break selectors snap to a whole logical group (a
                   trade category, a tbody, an option scenario). The slicer
                   prefers these over individual rows so a category list is
                   never split mid-section. */
                const strongBreakSel = ".sub-section-body, .sub-materials-trade-group, .sub-scenario-card, .sub-option-breakdown-card, .sub-clause-block, .sub-doc-schedule-section, .sub-doc-schedule-day-group, .sub-gantt-section, .sub-gantt-row, .sub-photos-montage, .sub-doc-notes, .sub-doc-footer";
                const weakBreakSel = "tr, .sub-pdf-paragraph, .sub-material-card, .sub-option-pill, .sub-photo-slot, li";
                const measureBottoms = (sel) => {
                    try {
                        const arr = Array.from(node.querySelectorAll(sel)).map((el) => {
                            const r = el.getBoundingClientRect();
                            return Math.max(0, Math.round((r.bottom - baseRect.top) * SCALE));
                        });
                        return [...new Set(arr)].sort((a, b) => a - b);
                    } catch (_e) { return []; }
                };
                const strongBreaksPx = measureBottoms(strongBreakSel);
                const weakBreaksPx = measureBottoms(weakBreakSel);
                const breakPointsPx = [...new Set([...strongBreaksPx, ...weakBreaksPx])].sort((a, b) => a - b);

                /* Yield to the event loop before each (heavy) html2canvas
                   pass so the UI thread can paint progress / accept clicks
                   instead of locking up for the full export duration. */
                await new Promise((r) => setTimeout(r, 0));

                let canvas;
                try {
                    canvas = await html2canvas(node, {
                        scale: SCALE,
                        backgroundColor: "#ffffff",
                        useCORS: true,
                        allowTaint: false,
                        imageTimeout: 3000,
                        logging: false
                    });
                } catch (e) {
                    console.warn("[Submission] block render failed", e);
                    continue;
                }
                if (!canvas || !canvas.width || !canvas.height) continue;
                const blockHmm = (canvas.height / canvas.width) * printWmm;
                const dataUrl = canvas.toDataURL("image/jpeg", 0.85);

                if (node.__scaleToFitPage) {
                    const fittedHmm = Math.min(blockHmm, printHmm);
                    const fittedWmm = blockHmm > printHmm
                        ? printWmm * (printHmm / blockHmm)
                        : printWmm;
                    const fittedXmm = marginSideMm + ((printWmm - fittedWmm) / 2);
                    placeImage(dataUrl, fittedHmm, fittedWmm, fittedXmm);
                    yMm += blockGapMm;
                    if (node.__forcePageAfter) {
                        drawFooter();
                        pdf.addPage();
                        pageIndex += 1;
                        yMm = marginTopMm;
                        drawHairline();
                    }
                    continue;
                }

                if (blockHmm <= printHmm + 0.5) {
                    // Whole block fits on a single page → never split it
                    placeImage(dataUrl, blockHmm);
                    yMm += blockGapMm;
                    if (node.__forcePageAfter) {
                        drawFooter();
                        pdf.addPage();
                        pageIndex += 1;
                        yMm = marginTopMm;
                        drawHairline();
                    }
                } else {
                    // Block taller than a page → slice at measured break points
                    const pxPerMm = canvas.width / printWmm;
                    let renderedPx = 0;
                    const totalPx = canvas.height;
                    /* Smart start: if at top of block and no STRONG break fits
                       in the remaining space, skip to a fresh page so the
                       whole first section (e.g. Main-d'œuvre) starts clean.
                       Only do this when a fresh page would help (we're not
                       already at the top). */
                    if (yMm > marginTopMm + 4 && strongBreaksPx.length > 0) {
                        const firstStrong = strongBreaksPx[0];
                        const tailPx = Math.floor((pageBottomMm - yMm) * pxPerMm);
                        if (firstStrong > tailPx + 40 /* px = ~5mm tolerance */) {
                            drawFooter();
                            pdf.addPage();
                            pageIndex += 1;
                            yMm = marginTopMm;
                            drawHairline();
                        }
                    }
                    while (renderedPx < totalPx) {
                        if (pageBottomMm - yMm < 30) {
                            drawFooter();
                            pdf.addPage();
                            pageIndex += 1;
                            yMm = marginTopMm;
                            drawHairline();
                        }
                        const availableMm = pageBottomMm - yMm;
                        const maxSlicePx = Math.floor(availableMm * pxPerMm);
                        const remainingPx = totalPx - renderedPx;
                        let cutPx = renderedPx + Math.min(maxSlicePx, remainingPx);

                        // Look for the largest measured break point that fits
                        // in (renderedPx, renderedPx + maxSlicePx]. This keeps
                        // table rows and paragraphs whole.
                        if (renderedPx + maxSlicePx < totalPx) {
                            const upper = renderedPx + maxSlicePx;
                            // Strong break first (whole tbody / category / scenario)
                            let bestStrong = -1;
                            for (const bp of strongBreaksPx) {
                                if (bp > renderedPx + 8 && bp <= upper && bp > bestStrong) bestStrong = bp;
                                if (bp > upper) break;
                            }
                            let bestBreak = bestStrong;
                            if (bestBreak <= 0) {
                                for (const bp of weakBreaksPx) {
                                    if (bp > renderedPx + 8 && bp <= upper && bp > bestBreak) bestBreak = bp;
                                    if (bp > upper) break;
                                }
                            }
                            if (bestBreak > 0) {
                                cutPx = bestBreak;
                            } else if (yMm > marginTopMm + 2 && availableMm < (printHmm - 4)) {
                                /* No safe break fits in the remaining space and
                                   we still have content above. Move to a new
                                   page (where the full page height will be
                                   available) and try again — this prevents
                                   cutting a paragraph in half just because
                                   the page tail is too short. */
                                drawFooter();
                                pdf.addPage();
                                pageIndex += 1;
                                yMm = marginTopMm;
                                drawHairline();
                                continue;
                            }
                            /* else: full page available and still no break →
                               this block is taller than a full page. Cut at
                               maxSlicePx as a last resort. */
                        }

                        const slicePx = cutPx - renderedPx;
                        if (slicePx <= 0) break;
                        const slice = document.createElement("canvas");
                        slice.width = canvas.width;
                        slice.height = slicePx;
                        const sctx = slice.getContext("2d");
                        sctx.fillStyle = "#ffffff";
                        sctx.fillRect(0, 0, slice.width, slice.height);
                        sctx.drawImage(canvas, 0, renderedPx, canvas.width, slicePx, 0, 0, canvas.width, slicePx);
                        const sliceHmm = slicePx / pxPerMm;
                        pdf.addImage(slice.toDataURL("image/jpeg", 0.85), "JPEG", marginSideMm, yMm, printWmm, sliceHmm, undefined, "FAST");
                        yMm += sliceHmm;
                        renderedPx += slicePx;
                        if (renderedPx < totalPx) {
                            drawFooter();
                            pdf.addPage();
                            pageIndex += 1;
                            yMm = marginTopMm;
                            drawHairline();
                        }
                    }
                    yMm += blockGapMm;
                }
            }
            drawFooter();

            const safeQuote = String(quoteNumber || "soumission").replace(/[^A-Za-z0-9_-]+/g, "_");
            const fileName = `${safeQuote}.pdf`;
            /* OneDrive intercepts any browser write that lands in a
               OneDrive-synced folder (Desktop/Documents) and replaces the
               file with a 0-byte cloud placeholder. That happens for both
               showSaveFilePicker → writable.write(blob) AND <a download>
               to the browser's default download folder when that folder is
               itself inside OneDrive. The on-disk PDF then fails to open
               ("Unsafe attempt to load URL file:///… 'file:' URLs are
               treated as unique security origins").
               REAL fix: open the blob: URL in a new tab. The blob is held
               in memory by the browser — OneDrive cannot touch it — and
               the user previews the PDF in Edge's built-in viewer, then
               saves it themselves via Ctrl+S / the toolbar.
               See /memories/repo/onedrive-pdf-save-bug.md. */
            let blob;
            try {
                blob = pdf.output("blob");
                if (!blob || blob.size < 1024) {
                    throw new Error(`PDF blob looks empty (${blob ? blob.size : 0} bytes)`);
                }
            } catch (blobErr) {
                console.error("[Submission] failed to build PDF blob, falling back to pdf.save()", blobErr);
                pdf.save(fileName);
                blob = null;
            }
            if (blob) {
                let opened = false;
                let blobUrl = null;
                try {
                    blobUrl = URL.createObjectURL(blob);
                    const win = window.open(blobUrl, "_blank", "noopener");
                    if (win) {
                        try { win.document.title = fileName; } catch (_e) {}
                        opened = true;
                        console.info(`[Submission] PDF opened in new tab (${blob.size} bytes) as ${fileName}`);
                    } else {
                        console.warn("[Submission] window.open returned null (popup blocked?), falling back to anchor download");
                    }
                } catch (openErr) {
                    console.warn("[Submission] window.open failed, falling back to anchor download", openErr);
                }
                if (!opened) {
                    try {
                        const url = blobUrl || URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = fileName;
                        a.rel = "noopener";
                        a.target = "_blank";
                        a.style.display = "none";
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        blobUrl = url;
                        console.info(`[Submission] PDF downloaded via anchor (${blob.size} bytes) as ${fileName}`);
                    } catch (anchorErr) {
                        console.error("[Submission] anchor download failed, falling back to pdf.save()", anchorErr);
                        pdf.save(fileName);
                    }
                }
                if (blobUrl) {
                    setTimeout(() => { try { URL.revokeObjectURL(blobUrl); } catch (_e) {} }, 5 * 60 * 1000);
                }
            }
            try {
                const __endedAt = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
                const __seconds = Math.max(1, Math.round((__endedAt - __pdfStartedAt) / 1000));
                console.info(`[Submission] PDF export completed in ${__seconds}s`);
            } catch (_e) {}
        } catch (err) {
            console.error("[Submission] PDF export failed", err);
            alert(language === "en"
                ? "PDF export failed. Falling back to the print dialog."
                : "L'export PDF a \u00e9chou\u00e9. Bascule vers le dialogue d'impression.");
            window.print();
        } finally {
            if (stage.parentNode) stage.parentNode.removeChild(stage);
            setIsExporting(false);
        }
    }, [isExporting, language, primaryColor, quoteNumber, apiBaseUrl]);

    /* === legacy print-window export below (unused) === */
    const _legacyHandlePrint = () => {
        const docEl = documentRef.current;
        if (!docEl) { window.print(); return; }

        // Extract all CSS from page stylesheets
        let cssText = "";
        try {
            for (const sheet of document.styleSheets) {
                try {
                    for (const rule of sheet.cssRules) {
                        cssText += rule.cssText + "\n";
                    }
                } catch (_e) { /* cross-origin sheet, skip */ }
            }
        } catch (_e) {}

        const html = `<!DOCTYPE html><html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>Soumission</title>
<link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
${cssText}
*, *::before, *::after { box-sizing: border-box; }
html, body {
    margin: 0; padding: 0;
    background: #fff !important;
    color: #111 !important;
    font-family: "Sora", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    font-size: 14px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
}
.no-print { display: none !important; }
.submission-document {
    max-width: 900px !important;
    margin: 0 auto !important;
    padding: 28px 32px !important;
    background: #fff !important;
    border: none !important;
    box-shadow: none !important;
    border-radius: 0 !important;
    backdrop-filter: none !important;
    color: #111 !important;
}
.sub-doc-input, .sub-inline-input {
    color: #111 !important; border-bottom-color: #ccc !important;
    background: transparent !important;
}
.sub-doc-notes-input {
    color: #111 !important; background: #f9f9f9 !important;
    border-color: #ddd !important;
}
.sub-doc-meta-title, .submission-quote-badge, .sub-section-label,
.sub-doc-party-eyebrow, .sub-total-value--grand, .sub-add-btn { color: ${primaryColor} !important; }
.submission-quote-badge { background: ${hexToRgba(primaryColor, 0.1)} !important; border-color: ${primaryColor} !important; }
.sub-section-label { background: ${hexToRgba(primaryColor, 0.05)} !important; }
.sub-total-value, .sub-subtotal-value, .sub-cell--total,
.sub-line-total, .sub-summary-value, .sub-summary-label { color: #111 !important; }
.sub-total-label, .sub-subtotal-label { color: #555 !important; }
.sub-th { color: #888 !important; }
.sub-doc-meta-table th { color: #666 !important; }
.sub-doc-meta-table td, .sub-doc-input--company { color: #111 !important; }
.sub-doc-logo-placeholder, .sub-doc-logo-zone {
    background: ${hexToRgba(primaryColor, 0.06)} !important; color: ${primaryColor} !important;
    border-color: ${hexToRgba(primaryColor, 0.4)} !important;
}
.sub-doc-logo-img { object-fit: contain; }
.sub-doc-logo-overlay { display: none !important; }
.sub-doc-rbq { color: #666 !important; opacity: 1 !important; }
.sub-doc-header, .sub-doc-parties { border-bottom-color: #ddd !important; }
.sub-table-head-row { border-bottom-color: #ddd !important; }
.sub-line-row { border-bottom-color: #f0f0f0 !important; }
.sub-subtotals-body .sub-subtotal-row { border-top-color: #eee !important; }
.sub-totals-foot .sub-total-row { border-top-color: #eee !important; }
.sub-total-row--grand { border-top-color: ${primaryColor} !important; }
.sub-doc-type-script { color: ${primaryColor} !important; }
.sub-section-eyebrow { color: ${primaryColor} !important; }
.sub-doc-notes-label { color: ${primaryColor} !important; }
.sub-doc-input--company-hero { color: ${accentColor} !important; }
.sub-info-label { color: ${accentColor} !important; }
.sub-doc-title-divider { background: linear-gradient(90deg, ${accentColor} 0%, transparent 100%) !important; }
.sub-doc-footer { border-top-color: #ddd !important; }
.sub-signature-line { background: #ccc !important; }
.sub-doc-footer-signature p { color: #666 !important; }
.sub-clause-block { border-top-color: #ddd !important; }
.sub-clause-block:last-child { border-bottom-color: #ddd !important; }
.sub-clause-title { color: #111 !important; font-weight: 700 !important; }
.sub-clause-heading { color: #222 !important; }
.sub-clause-body { color: #333 !important; }
.sub-clause-body strong, .sub-clause-list li strong { color: #111 !important; }
.sub-clause-list li { color: #333 !important; }
.sub-photo-slot { background: #f5f5f5 !important; border-color: #ddd !important; }
.sub-photo-empty { color: #aaa !important; }
.sub-material-card { background: #f9f9f9 !important; border-color: #eee !important; }
.sub-material-category { color: ${primaryColor} !important; }
.sub-material-desc, .sub-material-price { color: #333 !important; }
.sub-material-url { color: #2563eb !important; }
.sub-section-eyebrow { color: #888 !important; }
@media print {
    .no-print { display: none !important; }
    html, body { margin: 0; padding: 0; }
}
</style>
</head>
<body>
${docEl.outerHTML}
</body></html>`;

        const printWin = window.open("", "_blank", "width=960,height=760");
        if (!printWin) {
            // Popup blocked — fall back to direct print
            window.print();
            return;
        }
        printWin.document.write(html);
        printWin.document.close();
        printWin.focus();
        // Give fonts and images time to load before printing
        setTimeout(() => { printWin.print(); }, 700);
    };
    void _legacyHandlePrint;
    const logoSrc = companyProfile?.logoUrl || null;
    const hasMaterials = materialRows.length > 0;
    const materialCount = materialRows.length;

    /* Derived pitch — auto-generated 1-paragraph intro that personalizes the
       quote with client name + project + headline materials. The user can
       override via `pitchOverride`. */
    const derivedPitch = useMemo(() => {
        if (pitchOverride && pitchOverride.trim()) return pitchOverride;
        const firstName = String(clientName || "").trim().split(/\s+/)[0] || "";
        const project = String(projectDescription || "").trim();
        const isEn = language === "en";
        if (!firstName && !project) return "";
        const headlineMaterials = materialRows
            .filter((m) => m.description || m.category)
            .slice(0, 3)
            .map((m) => String(m.description || m.category).trim())
            .filter(Boolean);
        const matsBlurb = headlineMaterials.length
            ? (isEn
                ? ` We've selected ${headlineMaterials.slice(0, 2).join(" and ")}${headlineMaterials.length > 2 ? " and other premium finishes" : ""} to match the design intent.`
                : ` Nous avons retenu ${headlineMaterials.slice(0, 2).join(" et ")}${headlineMaterials.length > 2 ? " et d'autres finitions soignées" : ""} pour respecter l'intention design.`)
            : "";
        const durationBlurb = workDuration
            ? (isEn ? ` Estimated duration: ${workDuration}.` : ` Durée estimée : ${workDuration}.`)
            : "";
        const greeting = firstName
            ? (isEn ? `${firstName}, ` : `${firstName}, `)
            : "";
        const projBlurb = project
            ? (isEn
                ? `here is the detailed proposal for your ${project.toLowerCase()} project`
                : `voici la proposition détaillée pour votre projet de ${project.toLowerCase()}`)
            : (isEn ? "here is your detailed proposal" : "voici votre proposition détaillée");
        return `${greeting}${projBlurb}.${matsBlurb}${durationBlurb}`;
    }, [pitchOverride, clientName, projectDescription, language, materialRows, workDuration]);

    /* Days helper for the timeline Gantt — convert phases array into
       cumulative bar segments. */
    const timelineComputed = useMemo(() => {
        const phases = Array.isArray(timelinePhases) ? timelinePhases : [];
        const totalDays = phases.reduce((sum, p) => sum + (Number(p.days) || 0), 0);
        if (totalDays <= 0) return { phases: [], totalDays: 0 };
        let cursor = 0;
        const enriched = phases.map((p, i) => {
            const days = Math.max(0, Number(p.days) || 0);
            const startPct = totalDays > 0 ? (cursor / totalDays) * 100 : 0;
            const widthPct = totalDays > 0 ? (days / totalDays) * 100 : 0;
            cursor += days;
            return {
                idx: i,
                label: String(p.label || ""),
                days,
                startPct,
                widthPct,
                startDay: cursor - days + 1,
                endDay: cursor
            };
        });
        return { phases: enriched, totalDays };
    }, [timelinePhases]);

    /* Square footage + auto-suggested market range based on dimensions and
       project type. Heuristics calibrated against Quebec 2024-2026 market
       data (HomeStars, RenoAssistance, APCHQ benchmarks). */
    const dimensionsInfo = useMemo(() => {
        const L = Number(roomLength) || 0;
        const W = Number(roomWidth) || 0;
        const H = Number(roomHeight) || 0;
        const sqft = L > 0 && W > 0 ? L * W : 0;
        const wallSqft = (L > 0 && W > 0 && H > 0) ? Math.round((2 * L * H) + (2 * W * H)) : 0;
        return { L, W, H, sqft, wallSqft };
    }, [roomLength, roomWidth, roomHeight]);

    const suggestedMarketRange = useMemo(() => {
        const { sqft } = dimensionsInfo;
        if (sqft <= 0) return null;
        const proj = String(projectDescription || "").toLowerCase();

        // Project type — simple keyword match on the Objet field.
        let kind = "generic";
        let kindLabel = language === "en" ? "Renovation" : "Rénovation";
        if (/salle de bain|bain|bathroom|powder|salle d'eau|douche|toilette/.test(proj)) {
            kind = "bath";
            kindLabel = language === "en" ? "Bathroom" : "Salle de bain";
        } else if (/cuisine|kitchen/.test(proj)) {
            kind = "kitchen";
            kindLabel = language === "en" ? "Kitchen" : "Cuisine";
        } else if (/sous-sol|basement/.test(proj)) {
            kind = "basement";
            kindLabel = language === "en" ? "Basement" : "Sous-sol";
        }

        // Per-sqft bands for Quebec 2024-2026, by tier (CAD all-in incl. taxes).
        // Tier comes from a single dropdown the user picks (qualityTier state).
        // No regex magic, no premium-signal soup — predictable & honest.
        const tiers = {
            economy:  { bath: [280, 420], kitchen: [240, 380], basement: [70,  130], generic: [90,  170], label: language === "en" ? "Economy" : "Économique" },
            mid:      { bath: [420, 720], kitchen: [360, 620], basement: [110, 220], generic: [140, 280], label: language === "en" ? "Mid-range" : "Milieu de gamme" },
            premium:  { bath: [720, 1100], kitchen: [620, 950], basement: [220, 360], generic: [280, 460], label: language === "en" ? "Premium" : "Haut de gamme" },
            luxury:   { bath: [1100, 1700], kitchen: [950, 1500], basement: [360, 580], generic: [460, 750], label: language === "en" ? "Luxury" : "Luxe" }
        };
        const tier = tiers[qualityTier] || tiers.mid;
        const [perLow, perHigh] = tier[kind] || tier.generic;

        return {
            kind,
            tier: qualityTier,
            label: `${kindLabel} · ${tier.label} (Québec 2024-2026)`,
            low: Math.round(sqft * perLow / 100) * 100,
            high: Math.round(sqft * perHigh / 100) * 100,
            perSqftLow: perLow,
            perSqftHigh: perHigh,
        };
    }, [dimensionsInfo, projectDescription, qualityTier, language]);
    const lighterPrimary = lightenHex(primaryColor, 45);
    const themeCSS = [
        `.submission-document .sub-doc-type-script{color:${primaryColor};}`,
        `.submission-document .sub-total-value--grand{color:${primaryColor};}`,
        `.submission-document .sub-total-row--grand{border-top-color:${primaryColor}!important;background:${hexToRgba(primaryColor,0.04)}!important;}`,
        `.submission-document .sub-doc-title-divider{background:linear-gradient(90deg,${accentColor} 0%,${accentColor}55 60%,transparent 100%);}`,
        `.submission-document .sub-doc-input--company-hero{color:${accentColor};}`,
        `.submission-document .sub-section-eyebrow,.submission-document .sub-section-label,.submission-document .sub-doc-notes-label,.submission-document .sub-doc-empty-icon,.submission-document .sub-material-category{color:${primaryColor};}`,
        `.submission-document .sub-info-label{color:${accentColor};}`,
        `.submission-document .sub-cell,.submission-document .sub-doc-contact-block .sub-doc-input--contact{color:${docTextColor};}`,
        `.submission-document .sub-inline-input,.submission-document .sub-doc-input{color:${docTextColor};}`,
        `.submission-document .sub-inline-input:focus,.submission-document .sub-doc-input:focus,.submission-document .sub-doc-input--contact:focus{border-bottom-color:${primaryColor};}`,
        `.submission-document .sub-add-btn:hover{border-color:${primaryColor};color:${primaryColor};}`,
        `.submission-document .sub-add-btn{border-color:${hexToRgba(primaryColor,0.3)};color:${hexToRgba(primaryColor,0.65)};}`,
        `.submission-document .sub-photo-slot:hover{border-color:${primaryColor};}`,
        `.submission-document .sub-photo-plus{color:${primaryColor};}`,
        `.submission-document .sub-doc-logo-placeholder{color:${primaryColor};}`,
        `.submission-document::before{background:linear-gradient(90deg,${primaryColor},${lighterPrimary},${primaryColor})!important;}`,
        `.submission-document .sub-table-head-row{background:${hexToRgba(accentColor,0.05)};}`,
        `.submission-document .sub-clause-title{color:${accentColor};}`,
        `.submission-document .sub-material-price{color:${accentColor};}`,
        `.submission-document .sub-section-header-row td{background:${hexToRgba(primaryColor,0.04)};}`,
    ].join("\n");

    // ── Banner renderer for 14 header styles ───────────────────────────
    const makeLogoZone = (extraClass = "", lightMode = false) => (
        <div
            className={`sub-doc-logo-zone${extraClass ? " " + extraClass : ""}`}
            onClick={() => logoInputRef.current?.click()}
            title={tx("Cliquez pour importer votre logo")}
        >
            {logoSrc
                ? <img src={logoSrc} alt="Logo" className="sub-doc-logo-img" />
                : <div className={`sub-doc-logo-placeholder${lightMode ? " sub-doc-logo-placeholder--light" : ""}`}>
                    <span>{contractorName ? contractorName.slice(0, 2).toUpperCase() : "CO"}</span>
                    <span className="sub-doc-logo-hint">{tx("Logo")}</span>
                  </div>
            }
            <div className="sub-doc-logo-overlay no-print">{tx("Changer")}</div>
            <input ref={logoInputRef} type="file" accept="image/*" className="sub-photo-input" onChange={handleLogoFile} />
        </div>
    );
    const renderBanner = () => {
        // ── prism: diagonal polygon cut, color left / white right ──────
        if (headerStyle === "prism") {
            return (
                <div className="sub-doc-banner sub-doc-banner--prism"
                    style={{ "--t-primary": primaryColor, "--t-accent": accentColor }}>
                    {makeLogoZone("sub-doc-logo-zone--left", isDarkColor(primaryColor))}
                </div>
            );
        }
        // ── topband: FreshBooks — thick top color bar + large label ────
        if (headerStyle === "topband") {
            return (
                <div className="sub-doc-banner sub-doc-banner--topband">
                    <div className="sub-topband-colorbar" style={{ background: primaryColor }} />
                    <div className="sub-topband-body">
                        {makeLogoZone("sub-doc-logo-zone--sm")}
                        <div className="sub-topband-label" style={{ color: primaryColor }}>
                            {language === "en" ? "QUOTATION" : "SOUMISSION"}
                        </div>
                    </div>
                </div>
            );
        }
        // ── split: Canva — left color panel / right white with script ──
        if (headerStyle === "split") {
            return (
                <div className="sub-doc-banner sub-doc-banner--split">
                    <div className="sub-split-left" style={{ background: primaryColor }}>
                        {makeLogoZone("", true)}
                    </div>
                    <div className="sub-split-right">
                        <span className="sub-split-script" style={{ color: primaryColor }}>
                            {language === "en" ? "Quotation" : "Soumission"}
                        </span>
                        {showRbq && contractorRbq && <span className="sub-split-rbq">RBQ {contractorRbq}</span>}
                    </div>
                </div>
            );
        }
        // ── corporate: QuickBooks — dark bg + left accent stripe ───────
        if (headerStyle === "corporate") {
            return (
                <div className="sub-doc-banner sub-doc-banner--corporate"
                    style={{ background: accentColor, "--t-primary": primaryColor }}>
                    <div className="sub-corporate-accent-line" style={{ background: primaryColor }} />
                    <div className="sub-corporate-content">
                        {makeLogoZone("", true)}
                        <div className="sub-corporate-doctype"
                            style={{ color: hexToRgba("#ffffff", 0.5) }}>
                            {language === "en" ? "QUOTATION" : "SOUMISSION"}
                        </div>
                    </div>
                </div>
            );
        }
        // ── chevron: bold arrow shapes from left edge ────────────────
        if (headerStyle === "chevron") {
            return (
                <div className="sub-doc-banner sub-doc-banner--chevron"
                    style={{ "--t-primary": primaryColor }}>
                    <div className="sub-chevron-deco" aria-hidden="true">
                        <div className="sub-chevron-shape sub-chevron-shape--1" />
                        <div className="sub-chevron-shape sub-chevron-shape--2" />
                        <div className="sub-chevron-shape sub-chevron-shape--3" />
                    </div>
                    {makeLogoZone()}
                </div>
            );
        }
        // ── luxe: premium dark — logo left / thin line / spaced label ──
        if (headerStyle === "luxe") {
            return (
                <div className="sub-doc-banner sub-doc-banner--luxe"
                    style={{ background: accentColor, "--t-primary": primaryColor }}>
                    {makeLogoZone("sub-doc-logo-zone--left", true)}
                    <div className="sub-luxe-divider" style={{ background: primaryColor }} />
                    <div className="sub-luxe-right">
                        <span className="sub-luxe-doctype"
                            style={{ color: hexToRgba(primaryColor, 0.88) }}>
                            {language === "en" ? "QUOTATION" : "SOUMISSION"}
                        </span>
                    </div>
                </div>
            );
        }
        // ── geo: geometric triangle overlay ──────────────────────────
        if (headerStyle === "geo") {
            return (
                <div className="sub-doc-banner sub-doc-banner--geo"
                    style={{ "--t-primary": primaryColor, "--t-accent": accentColor }}>
                    {makeLogoZone()}
                </div>
            );
        }
        // ── fade: left-to-right color→white gradient ─────────────────
        if (headerStyle === "fade") {
            return (
                <div className="sub-doc-banner sub-doc-banner--fade"
                    style={{ background: `linear-gradient(to right, ${primaryColor} 0%, #f9fafb 68%)`,
                             "--t-primary": primaryColor }}>
                    {makeLogoZone("sub-doc-logo-zone--left", isDarkColor(primaryColor))}
                </div>
            );
        }
        // ── scan: precision fine diagonal lines ──────────────────────
        if (headerStyle === "scan") {
            return (
                <div className="sub-doc-banner sub-doc-banner--scan"
                    style={{ "--t-primary": primaryColor }}>
                    {makeLogoZone()}
                </div>
            );
        }
        // ── wave: SVG wave cutout at bottom ──────────────────────────
        if (headerStyle === "wave") {
            return (
                <div className="sub-doc-banner sub-doc-banner--wave" style={{ background: primaryColor }}>
                    {makeLogoZone("", true)}
                    <svg className="sub-wave-svg" viewBox="0 0 860 58" preserveAspectRatio="none" aria-hidden="true">
                        <path d="M0,36 C80,54 200,12 340,30 C480,50 560,10 700,26 C800,42 840,20 860,28 L860,58 L0,58 Z" fill="#ffffff" />
                    </svg>
                </div>
            );
        }
        // ── bar: compact color band ───────────────────────────────────
        if (headerStyle === "bar") {
            return (
                <div className="sub-doc-banner sub-doc-banner--bar" style={{ background: primaryColor }}>
                    {makeLogoZone("sub-doc-logo-zone--sm", true)}
                </div>
            );
        }
        // ── solid: full color fill ────────────────────────────────────
        if (headerStyle === "solid") {
            return (
                <div className="sub-doc-banner sub-doc-banner--solid" style={{ background: primaryColor }}>
                    {makeLogoZone("", isDarkColor(primaryColor))}
                </div>
            );
        }
        // ── diagonal (default): silver metallic stripes ───────────────
        return (
            <div className="sub-doc-banner sub-doc-banner--diagonal">
                <div className="sub-doc-banner-deco" aria-hidden="true">
                    <div className="sub-doc-banner-stripe s1"></div>
                    <div className="sub-doc-banner-stripe s2"></div>
                    <div className="sub-doc-banner-stripe s3"></div>
                    <div className="sub-doc-banner-stripe s4" style={{ background: hexToRgba(primaryColor, 0.15) }}></div>
                </div>
                {makeLogoZone()}
            </div>
        );
    };

    const toolbarSummary = [
        hidePrices
            ? (language === "en" ? "Amounts hidden" : "Montants masqués")
            : (language === "en" ? "Amounts visible" : "Montants visibles"),
        showDetailedPrices
            ? (language === "en" ? "Detailed lines" : "Postes détaillés")
            : (language === "en" ? "Summary totals" : "Totaux seulement"),
        taxesIncluded
            ? (language === "en" ? "GST/QST included" : "TPS/TVQ incluses")
            : (language === "en" ? "Taxes excluded" : "Taxes exclues")
    ].join(" · ");

    return (
        <section className="submission-section">
            {/* Toolbar */}
            <div className="submission-toolbar no-print">
                <div className="submission-toolbar-main">
                    <div className="submission-toolbar-left">
                        <span className="submission-toolbar-kicker">
                            {language === "en" ? "Client-facing proposal" : "Document client"}
                        </span>
                        <div className="submission-toolbar-heading">
                            <h1 className="submission-toolbar-title">
                                {language === "en" ? "Quote Builder" : "Soumission"}
                            </h1>
                            <span className="submission-quote-badge">{quoteNumber}</span>
                        </div>
                        <p className="submission-toolbar-summary">{toolbarSummary}</p>
                    </div>
                    <div className="submission-toolbar-right">
                        <label className="sub-tax-toggle no-print">
                            <input
                                type="checkbox"
                                checked={taxesIncluded}
                                onChange={(e) => setTaxesIncluded(e.target.checked)}
                            />
                            TPS/TVQ
                        </label>
                        <div className="submission-toolbar-primary-actions">
                            <AideButton language={language} onClick={() => setIsAideOpen(true)} />
                            {typeof onStartBlankSubmission === "function" ? (
                                <button
                                    className="sub-section-toggle-btn sub-blank-submission-btn"
                                    type="button"
                                    onClick={onStartBlankSubmission}
                                    title={language === "en"
                                        ? "Start a fresh blank quote without going through the AI workflow"
                                        : "Démarrer une soumission vierge sans passer par les étapes IA"}
                                >
                                    <span aria-hidden="true">＋</span>{" "}
                                    {language === "en" ? "New blank quote" : "Nouvelle soumission vierge"}
                                </button>
                            ) : null}
                            <button
                                className="sub-section-toggle-btn sub-bundle-btn"
                                type="button"
                                onClick={handleExportBundle}
                                disabled={isExportingBundle}
                                title={language === "en"
                                    ? "Export complete project folder (photos, materials, prices, links) as a ZIP ready to drop into Dropbox or Drive"
                                    : "Exporter le dossier complet du projet (photos, matériaux, prix, liens) en ZIP prêt à glisser dans Dropbox ou Drive"}
                            >
                                <span aria-hidden="true">📦</span>{" "}
                                {isExportingBundle
                                    ? (language === "en" ? "Building…" : "Préparation…")
                                    : (language === "en" ? "Project folder (.zip)" : "Dossier projet (.zip)")}
                            </button>
                            <button
                                className="submission-print-btn"
                                type="button"
                                onClick={handlePrint}
                                disabled={isExporting}
                                title={language === "en"
                                    ? "Download a PDF copy of this quote (preparation runs in your browser — plan for ~60-120 seconds)"
                                    : "Télécharger une copie PDF de cette soumission (préparation dans votre navigateur — prévoir environ 60 à 120 secondes)"}
                            >
                                <span aria-hidden="true">⬇</span>{" "}
                                {isExporting
                                    ? (language === "en" ? "Preparing… (≈60-120s)" : "Préparation… (≈60-120s)")
                                    : (language === "en" ? "Download PDF" : "Télécharger PDF")}
                            </button>
                        </div>
                    </div>
                </div>

                <div className="submission-toolbar-groups">
                    <div className="submission-toolbar-group">
                        <span className="submission-toolbar-group-label">
                            {language === "en" ? "Source" : "Source"}
                        </span>
                        <button
                            className="sub-section-toggle-btn sub-section-toggle-btn--active"
                            type="button"
                            onClick={convertFromEstimate}
                            title={language === "en"
                                ? "Copy every line from the estimate into this submission (overwrites current lines)."
                                : "Recopier toutes les lignes de l'estimé dans la soumission (écrase les lignes actuelles)."}
                        >
                            <span aria-hidden="true">⇩</span>{" "}
                            {language === "en" ? "Convert from estimate" : "Convertir depuis l'estimé"}
                        </button>
                    </div>
                    <div className="submission-toolbar-group">
                        <span className="submission-toolbar-group-label">
                            {language === "en" ? "Content" : "Contenu"}
                        </span>
                        <button className="sub-section-toggle-btn" type="button" onClick={() => setShowPhotos((v) => !v)}>
                            {showPhotos ? (language === "en" ? "Photos ✓" : "Photos ✓") : (language === "en" ? "Photos" : "Photos")}
                        </button>
                        <button className="sub-section-toggle-btn" type="button" onClick={() => setShowShareQr((v) => !v)} title={language === "en" ? "Show/hide QR code link block" : "Afficher/cacher le bloc lien & QR"}>
                            {showShareQr ? (language === "en" ? "QR ✓" : "QR ✓") : "QR"}
                        </button>
                        {hasMaterials && (
                            <button className="sub-section-toggle-btn" type="button" onClick={() => setShowMaterials((v) => !v)}>
                                {showMaterials ? (language === "en" ? "Materials ✓" : "Matériaux ✓") : (language === "en" ? "Materials" : "Matériaux")}
                            </button>
                        )}
                    </div>

                    <div className="submission-toolbar-group">
                        <span className="submission-toolbar-group-label">
                            {language === "en" ? "Presentation" : "Présentation"}
                        </span>
                        <button
                            className={`sub-section-toggle-btn${showDetailedPrices ? " sub-section-toggle-btn--active" : ""}`}
                            type="button"
                            onClick={() => setShowDetailedPrices((v) => !v)}
                            title={showDetailedPrices ? (language === "en" ? "Switch to summary view" : "Afficher seulement les totaux") : (language === "en" ? "Show all line items" : "Afficher le détail des postes")}
                        >
                            {showDetailedPrices
                                ? (language === "en" ? "Detailed ✓" : "Détaillé ✓")
                                : (language === "en" ? "Totals only" : "Totaux seuls")}
                        </button>
                        <button
                            className={`sub-section-toggle-btn sub-hide-prices-btn${hidePrices ? " sub-section-toggle-btn--active sub-hide-prices-btn--on" : ""}`}
                            type="button"
                            onClick={() => setHidePrices((v) => !v)}
                            title={language === "en"
                                ? "Hide all prices (for sharing the quote without amounts, e.g. with a tenant)"
                                : "Cacher tous les prix (pour partager la soumission sans montants, ex. avec un locataire)"}
                        >
                            <span aria-hidden="true">{hidePrices ? "◉" : "🙈"}</span>{" "}
                            {hidePrices
                                ? (language === "en" ? "Show prices again" : "Réafficher les prix")
                                : (language === "en" ? "Hide prices" : "Cacher les prix")}
                        </button>
                        {hasAnyOptions && (
                            <button
                                className="sub-section-toggle-btn sub-collapse-options-btn"
                                type="button"
                                onClick={() => {
                                    if (window.confirm(language === "en"
                                        ? "Remove all alternative price options? Only the selected price for each line will remain."
                                        : "Retirer toutes les options de prix alternatives ? Seul le prix sélectionné sera conservé pour chaque ligne.")) {
                                        dispatch({ type: "COLLAPSE_ALL_TO_SELECTED" });
                                    }
                                }}
                                title={language === "en" ? "Remove all alternative options, keep only selected price" : "Retirer toutes les options alternatives, garder un seul prix par ligne"}
                            >
                                <span aria-hidden="true">×</span> {language === "en" ? "Single price" : "Un seul prix"}
                            </button>
                        )}
                    </div>

                    <div className="submission-toolbar-group">
                        <span className="submission-toolbar-group-label">
                            {language === "en" ? "Studio" : "Studio"}
                        </span>
                        <button
                            className={`sub-section-toggle-btn sub-theme-toggle-btn${showThemePanel ? " sub-section-toggle-btn--active" : ""}`}
                            type="button"
                            onClick={() => setShowThemePanel((v) => !v)}
                            title={language === "en" ? "Customize theme" : "Personnaliser les couleurs"}
                        >
                            <span aria-hidden="true">🎨</span> {language === "en" ? "Theme" : "Thème"}
                        </button>
                        <button
                            className={`sub-section-toggle-btn sub-sections-toggle-btn${showSectionsPanel ? " sub-section-toggle-btn--active" : ""}`}
                            type="button"
                            onClick={() => setShowSectionsPanel((v) => !v)}
                            title={language === "en" ? "Toggle wow sections (cover, banner, payment plan, timeline, market…)" : "Activer/désactiver les sections vendeur (page de garde, bannière, plan de paiement, échéancier, marché…)"}
                        >
                            <span aria-hidden="true">✨</span> {language === "en" ? "Wow sections" : "Sections vendeur"}
                        </button>
                        <button
                            className="sub-section-toggle-btn sub-recover-draft-btn"
                            type="button"
                            onClick={openRecoverPanel}
                            title={language === "en" ? "Recover a previous local draft" : "Récupérer un brouillon enregistré localement"}
                        >
                            <span aria-hidden="true">⟲</span> {language === "en" ? "Recover draft" : "Récupérer brouillon"}
                        </button>
                    </div>
                </div>
            </div>
            <WorkspaceAide workspaceId="soumission" language={language} isOpen={isAideOpen} onClose={() => setIsAideOpen(false)} />

            {/* Theme customizer panel */}
            {showThemePanel && (
                <div className="sub-theme-panel no-print">
                    {/* ── Palette presets row ── */}
                    <div className="sub-theme-presets-row">
                        <span className="sub-theme-section-label">{language === "en" ? "Palettes" : "Palettes"}</span>
                        <div className="sub-theme-presets">
                            {COLOR_PRESETS.map((preset) => (
                                <button
                                    key={preset.name}
                                    type="button"
                                    className="sub-theme-preset-btn"
                                    title={`${preset.name} — ${preset.style}`}
                                    onClick={() => {
                                        setPrimaryColor(preset.primary);
                                        setAccentColor(preset.accent);
                                        setDocTextColor(preset.text);
                                        setHeaderStyle(preset.style);
                                    }}
                                >
                                    <span className="sub-theme-preset-chip">
                                        <span className="sub-theme-preset-chip-bg" style={{ background: preset.accent }}></span>
                                        <span className="sub-theme-preset-chip-accent" style={{ background: preset.primary }}></span>
                                    </span>
                                    <span className="sub-theme-preset-name">{preset.name}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* ── Style tiles + color pickers ── */}
                    <div className="sub-theme-body-row">
                        {/* Style grid */}
                        <div className="sub-theme-styles-group">
                            <span className="sub-theme-section-label">{language === "en" ? "Header style" : "Style d'entête"}</span>
                            <div className="sub-theme-style-grid">
                                {HEADER_STYLES.map(({ id, labelFr, labelEn }) => (
                                    <button
                                        key={id}
                                        type="button"
                                        className={`sub-theme-style-tile${headerStyle === id ? " sub-theme-style-tile--active" : ""}`}
                                        style={{ "--t-primary": primaryColor, "--t-accent": accentColor, ...(headerStyle === id ? { borderColor: primaryColor } : {}) }}
                                        onClick={() => setHeaderStyle(id)}
                                    >
                                        <div className="sub-theme-style-preview" data-style={id}></div>
                                        <span className="sub-theme-style-tile-label">{language === "en" ? labelEn : labelFr}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Color pickers */}
                        <div className="sub-theme-colors-group">
                            <span className="sub-theme-section-label">{language === "en" ? "Colors" : "Couleurs"}</span>
                            {[
                                { label: language === "en" ? "Primary" : "Principale", value: primaryColor, set: setPrimaryColor,
                                                                    swatches: ["#c8960c","#1e40af","#16a34a","#9f1239","#7c3aed","#0d9488","#b45309","#db2777","#dc2626","#64748b","#0f172a","#e11d48","#ffffff"] },
                                { label: language === "en" ? "Secondary" : "Secondaire", value: accentColor, set: setAccentColor,
                                                                    swatches: ["#1f2937","#1e3a5f","#14532d","#881337","#2d1b69","#134e4a","#78350f","#831843","#0f172a","#292524","#111827","#1e293b","#ffffff"] },
                                { label: language === "en" ? "Text" : "Texte", value: docTextColor, set: setDocTextColor,
                                                                    swatches: ["#374151","#1e293b","#292524","#1e1b4b","#115e59","#334155","#4b5563","#6b7280","#111827","#1f2937","#500724","#3f1728","#ffffff"] },
                            ].map(({ label, value, set, swatches }) => (
                                <div key={label} className="sub-theme-color-row">
                                    <span className="sub-theme-color-label">{label}</span>
                                    <input type="color" className="sub-theme-color-input" value={value} onChange={(e) => set(e.target.value)} />
                                    <input type="text" className="sub-theme-hex-input" value={value} maxLength={7}
                                        onChange={(e) => { if (/^#[0-9a-fA-F]{0,6}$/.test(e.target.value)) set(e.target.value); }} />
                                    <div className="sub-theme-swatches">
                                        {swatches.map(c => (
                                            <button key={c} type="button" className="sub-theme-swatch" title={c}
                                                style={{ background: c, outline: value === c ? "2px solid #fff" : "none", boxShadow: value === c ? `0 0 0 3px ${c}` : "none" }}
                                                onClick={() => set(c)} />
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Wow / vendeur sections panel */}
            {showSectionsPanel && (
                <div className="sub-sections-panel no-print">
                    <div className="sub-sections-panel-header">
                        <h3 className="sub-sections-panel-title">
                            ✨ {language === "en" ? "Wow / sales sections" : "Sections vendeur"}
                        </h3>
                        <button type="button" className="sub-sections-close" onClick={() => setShowSectionsPanel(false)} aria-label="Close">×</button>
                    </div>
                    <p className="sub-sections-panel-hint">
                        {language === "en"
                            ? "Toggle premium sections that boost conversion: cover page, value banner, payment plan, timeline, market comparison."
                            : "Active/désactive les sections premium qui augmentent la conversion : page de garde, bannière de valeur, plan de paiement, échéancier, comparatif de marché."}
                    </p>
                    <div className="sub-sections-grid">
                        <label className="sub-sections-toggle">
                            <input type="checkbox" checked={showCoverPage} onChange={(e) => setShowCoverPage(e.target.checked)} />
                            <span><strong>{language === "en" ? "Cover page" : "Page de garde"}</strong> — {language === "en" ? "hero photo, client name, total" : "photo héro, nom du client, total"}</span>
                        </label>
                        <label className="sub-sections-toggle">
                            <input type="checkbox" checked={showValueBanner} onChange={(e) => setShowValueBanner(e.target.checked)} />
                            <span><strong>{language === "en" ? "Value banner" : "Bannière de valeur"}</strong> — {language === "en" ? "duration · materials · warranty" : "durée · matériaux · garantie"}</span>
                        </label>
                        <label className="sub-sections-toggle">
                            <input type="checkbox" checked={showTimeline} onChange={(e) => setShowTimeline(e.target.checked)} />
                            <span><strong>{language === "en" ? "Timeline (Gantt)" : "Échéancier visuel (Gantt)"}</strong> — {language === "en" ? "phases as horizontal bars" : "phases en barres horizontales"}</span>
                        </label>
                        <label className="sub-sections-toggle">
                            <input type="checkbox" checked={showPaymentSchedule} onChange={(e) => setShowPaymentSchedule(e.target.checked)} />
                            <span><strong>{language === "en" ? "Payment plan" : "Plan de paiement"}</strong> — {language === "en" ? "%-of-total breakdown" : "répartition % du total"}</span>
                        </label>
                        <label className="sub-sections-toggle">
                            <input type="checkbox" checked={showDimensions} onChange={(e) => setShowDimensions(e.target.checked)} />
                            <span><strong>{language === "en" ? "Room dimensions" : "Dimensions de la pièce"}</strong> — {language === "en" ? "L × W × H, sq.ft. + auto market range" : "L × l × H, pi² + fourchette marché auto"}</span>
                        </label>
                    </div>

                    <div className="sub-sections-block">
                        <span className="sub-sections-block-label">{language === "en" ? "Custom intro pitch (optional, overrides auto-generated)" : "Pitch d'intro personnalisé (optionnel, remplace l'auto-généré)"}</span>
                        <textarea
                            className="sub-sections-textarea"
                            value={pitchOverride}
                            onChange={(e) => setPitchOverride(e.target.value)}
                            placeholder={derivedPitch || (language === "en" ? "Auto-generated when client name + project description are filled." : "Auto-généré dès que le nom du client + le type de projet sont remplis.")}
                            rows={3}
                        />
                    </div>

                    <div className="sub-sections-block">
                        <span className="sub-sections-block-label">{language === "en" ? "Warranty (shown in value banner)" : "Garantie (affichée dans la bannière de valeur)"}</span>
                        <input
                            className="sub-sections-input"
                            type="text"
                            value={valueGuarantee}
                            onChange={(e) => setValueGuarantee(e.target.value)}
                            placeholder={language === "en" ? "e.g. 5 years labour" : "ex. 5 ans main-d'œuvre"}
                        />
                    </div>

                    <div className="sub-sections-block">
                        <span className="sub-sections-block-label">{language === "en" ? "Timeline phases (Gantt)" : "Phases de l'échéancier (Gantt)"}</span>
                        <div className="sub-sections-timeline-list">
                            {timelinePhases.map((p, i) => (
                                <div key={i} className="sub-sections-timeline-row">
                                    <input
                                        className="sub-sections-input sub-sections-input--label"
                                        type="text"
                                        value={p.label || ""}
                                        placeholder={language === "en" ? "Phase name (e.g. Demolition)" : "Nom de la phase (ex. Démolition)"}
                                        onChange={(e) => {
                                            const next = [...timelinePhases];
                                            next[i] = { ...next[i], label: e.target.value };
                                            setTimelinePhases(next);
                                        }}
                                    />
                                    <input
                                        className="sub-sections-input sub-sections-input--days"
                                        type="number"
                                        min="0"
                                        step="1"
                                        value={p.days ?? ""}
                                        placeholder={language === "en" ? "days" : "jours"}
                                        onChange={(e) => {
                                            const next = [...timelinePhases];
                                            next[i] = { ...next[i], days: e.target.value };
                                            setTimelinePhases(next);
                                        }}
                                    />
                                    <button
                                        type="button"
                                        className="sub-sections-row-remove"
                                        onClick={() => setTimelinePhases(timelinePhases.filter((_, j) => j !== i))}
                                        aria-label="Remove"
                                    >×</button>
                                </div>
                            ))}
                            <button
                                type="button"
                                className="sub-sections-add-row"
                                onClick={() => setTimelinePhases([...timelinePhases, { label: "", days: "" }])}
                            >+ {language === "en" ? "Add phase" : "Ajouter une phase"}</button>
                            {timelinePhases.length === 0 && (
                                <button
                                    type="button"
                                    className="sub-sections-add-row sub-sections-add-row--preset"
                                    onClick={() => setTimelinePhases(language === "en" ? [
                                        { label: "Demolition & prep", days: 3 },
                                        { label: "Plumbing & electrical", days: 4 },
                                        { label: "Tile / waterproofing", days: 5 },
                                        { label: "Cabinetry & finishes", days: 4 },
                                        { label: "Cleanup & inspection", days: 2 },
                                    ] : [
                                        { label: "Démolition et préparation", days: 3 },
                                        { label: "Plomberie et électricité", days: 4 },
                                        { label: "Carrelage / étanchéité", days: 5 },
                                        { label: "Ébénisterie et finitions", days: 4 },
                                        { label: "Nettoyage et inspection", days: 2 },
                                    ])}
                                >✦ {language === "en" ? "Use 5-phase preset" : "Utiliser un preset 5 phases"}</button>
                            )}
                        </div>
                    </div>

                    <div className="sub-sections-block">
                        <span className="sub-sections-block-label">{language === "en" ? "Payment plan (% must total 100)" : "Plan de paiement (les % doivent totaliser 100)"}</span>
                        <div className="sub-sections-timeline-list">
                            {paymentTerms.map((t, i) => (
                                <div key={i} className="sub-sections-timeline-row">
                                    <input
                                        className="sub-sections-input sub-sections-input--label"
                                        type="text"
                                        value={t.label || ""}
                                        placeholder={language === "en" ? "Milestone (e.g. On signing)" : "Étape (ex. À la signature)"}
                                        onChange={(e) => {
                                            const next = [...paymentTerms];
                                            next[i] = { ...next[i], label: e.target.value };
                                            setPaymentTerms(next);
                                        }}
                                    />
                                    <input
                                        className="sub-sections-input sub-sections-input--days"
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="1"
                                        value={t.pct ?? ""}
                                        placeholder="%"
                                        onChange={(e) => {
                                            const next = [...paymentTerms];
                                            next[i] = { ...next[i], pct: e.target.value };
                                            setPaymentTerms(next);
                                        }}
                                    />
                                    <button
                                        type="button"
                                        className="sub-sections-row-remove"
                                        onClick={() => setPaymentTerms(paymentTerms.filter((_, j) => j !== i))}
                                        aria-label="Remove"
                                    >×</button>
                                </div>
                            ))}
                            <button
                                type="button"
                                className="sub-sections-add-row"
                                onClick={() => setPaymentTerms([...paymentTerms, { label: "", pct: "" }])}
                            >+ {language === "en" ? "Add milestone" : "Ajouter une étape"}</button>
                        </div>
                    </div>

                    <div className="sub-sections-block">
                        <span className="sub-sections-block-label">
                            {language === "en"
                                ? "Market benchmark (optional — shows your quote vs. local average)"
                                : "Repère marché (optionnel — situe votre soumission vs. la moyenne du quartier)"}
                        </span>
                        <div className="sub-sections-market-row">
                            <input
                                className="sub-sections-input"
                                type="number"
                                min="0"
                                step="100"
                                value={marketLow}
                                onChange={(e) => setMarketLow(e.target.value)}
                                placeholder={language === "en" ? "Low ($)" : "Bas ($)"}
                            />
                            <input
                                className="sub-sections-input"
                                type="number"
                                min="0"
                                step="100"
                                value={marketHigh}
                                onChange={(e) => setMarketHigh(e.target.value)}
                                placeholder={language === "en" ? "High ($)" : "Haut ($)"}
                            />
                            <input
                                className="sub-sections-input"
                                type="text"
                                value={marketRegion}
                                onChange={(e) => setMarketRegion(e.target.value)}
                                placeholder={language === "en" ? "Region (e.g. Rosemont)" : "Quartier / région (ex. Rosemont)"}
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* Printable document */}
            <div className={`submission-document${hidePrices ? " submission-document--no-prices" : ""}`} ref={documentRef}>
            <div className="sub-doc-inner">
                {/* Injected theme styles (live preview) */}
                {/* eslint-disable-next-line react/no-danger */}
                <style dangerouslySetInnerHTML={{ __html: themeCSS }} />

                {/* ── Cover page (#1 wow) — first impression: hero photo + client name + total + valid date ── */}
                {showCoverPage && (coverPhotoOverride || afterPhoto || beforePhoto || afterPhoto2) && (
                    <div className="sub-cover-page" style={{ "--t-primary": primaryColor, "--t-accent": accentColor }}>
                        <div className="sub-cover-image-wrap">
                            <img
                                className="sub-cover-image"
                                src={coverPhotoOverride || afterPhoto || afterPhoto2 || beforePhoto}
                                alt={language === "en" ? "Project rendering" : "Rendu du projet"}
                            />
                            <div className="sub-cover-overlay" />
                        </div>
                        {/* Cover photo controls live OUTSIDE the image wrap so
                           they stack above .sub-cover-content (z:1). When they
                           sat inside .sub-cover-image-wrap (z:0) their own
                           z-index was capped by the parent stacking context
                           and the title/stats overlay swallowed every click. */}
                        <div className="sub-cover-photo-controls no-print">
                            <button
                                type="button"
                                className="sub-cover-photo-btn"
                                onClick={() => coverInputRef.current?.click()}
                                title={language === "en" ? "Choose a different cover photo" : "Choisir une autre photo de couverture"}
                            >
                                📷 {language === "en" ? "Change cover photo" : "Changer la photo"}
                            </button>
                            {coverPhotoOverride && (
                                <button
                                    type="button"
                                    className="sub-cover-photo-btn sub-cover-photo-btn--reset"
                                    onClick={() => setCoverPhotoOverride("")}
                                    title={language === "en" ? "Restore default photo" : "Restaurer la photo par défaut"}
                                >
                                    ↺ {language === "en" ? "Reset" : "Réinitialiser"}
                                </button>
                            )}
                            <input ref={coverInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleCoverPhotoFile} />
                        </div>
                        <div className="sub-cover-content">
                            <span className="sub-cover-eyebrow">
                                {language === "en" ? "Detailed proposal" : "Proposition détaillée"}
                            </span>
                            <h2 className="sub-cover-project">
                                {projectDescription || (language === "en" ? "Renovation project" : "Projet de rénovation")}
                            </h2>
                            {clientName && (
                                <p className="sub-cover-client">
                                    {language === "en" ? "Prepared for" : "Préparée pour"} <strong>{clientName}</strong>
                                </p>
                            )}
                            <div className="sub-cover-stats">
                                {!hidePrices && grandTotal > 0 && (
                                    <div className="sub-cover-stat sub-cover-stat--value">
                                        <span className="sub-cover-stat-label">{language === "en" ? "Project value" : "Valeur du projet"}</span>
                                        <span className="sub-cover-stat-num">{formatCAD(grandTotal)}</span>
                                        {taxesIncluded && <span className="sub-cover-stat-sub">{language === "en" ? "(taxes incl.)" : "(taxes incluses)"}</span>}
                                    </div>
                                )}
                                <div className="sub-cover-stat">
                                    <span className="sub-cover-stat-label">{language === "en" ? "Valid until" : "Valide jusqu'au"}</span>
                                    <span className="sub-cover-stat-num sub-cover-stat-num--date">
                                        {dateValid ? new Intl.DateTimeFormat(language === "en" ? "en-CA" : "fr-CA", { dateStyle: "long" }).format(new Date(dateValid + "T12:00:00")) : "—"}
                                    </span>
                                </div>
                                <div className="sub-cover-stat">
                                    <span className="sub-cover-stat-label">{language === "en" ? "Quote N°" : "Soumission N°"}</span>
                                    <span className="sub-cover-stat-num sub-cover-stat-num--date">{quoteNumber || "—"}</span>
                                </div>
                            </div>
                            {contractorName && (
                                <p className="sub-cover-contractor">
                                    {language === "en" ? "Submitted by" : "Soumise par"} <strong>{contractorName}</strong>
                                    {showRbq && contractorRbq && <span className="sub-cover-rbq"> · RBQ {contractorRbq}</span>}
                                </p>
                            )}
                        </div>
                    </div>
                )}

                {/* ── Banner zone ── */}
                {renderBanner()}

                {/* ── Company name row ── */}
                <div className="sub-doc-title-row">
                    <input
                        className="sub-doc-input sub-doc-input--company-hero"
                        type="text"
                        value={contractorName}
                        onChange={(e) => setContractorName(e.target.value)}
                        placeholder={tx("Nom de l'entreprise")}
                    />
                    <span className="sub-doc-type-script">
                        {language === "en" ? "Quotation" : "Soumission"}
                    </span>
                </div>
                <div className="sub-doc-title-divider"></div>

                {/* ── Info grid: left (meta + client) / right (contact) ── */}
                <div className="sub-doc-header">
                    <div className="sub-doc-header-left">
                        <table className="sub-doc-info-table">
                            <tbody>
                                <tr>
                                    <td className="sub-info-label">{tx("Soumission n°")}</td>
                                    <td className="sub-info-value">
                                        <input
                                            className="sub-doc-input sub-doc-input--name"
                                            type="text"
                                            value={quoteNumber}
                                            onChange={(e) => setQuoteNumber(e.target.value)}
                                            placeholder={tx("Soumission n°")}
                                            style={{ fontWeight: 700 }}
                                        />
                                    </td>
                                </tr>
                                <tr>
                                    <td className="sub-info-label">{tx("Date")}</td>
                                    <td className="sub-info-value">
                                        {new Intl.DateTimeFormat(language === "en" ? "en-CA" : "fr-CA", { dateStyle: "long" }).format(new Date(dateIssued + "T12:00:00"))}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="sub-info-label">{tx("Valide jusqu'au")}</td>
                                    <td className="sub-info-value">
                                        <input className="sub-doc-input sub-doc-input--date" type="date" value={dateValid} onChange={(e) => setDateValid(e.target.value)} />
                                    </td>
                                </tr>
                                <tr className="sub-info-spacer"><td colSpan={2}></td></tr>
                                <tr>
                                    <td className="sub-info-label sub-info-label--to">{tx("À")}&nbsp;:</td>
                                    <td className="sub-info-value sub-info-client">
                                        {clientDirectory.length > 0 && (
                                            <div className="sub-doc-row no-print" style={{ alignItems: "center", gap: 6, marginBottom: 4 }}>
                                                <select
                                                    className="sub-doc-input"
                                                    value={selectedClientId}
                                                    onChange={(e) => handleSelectSavedClient(e.target.value)}
                                                    style={{ flex: 1, minWidth: 0 }}
                                                >
                                                    <option value="">{language === "en" ? "— Saved clients —" : "— Clients enregistrés —"}</option>
                                                    {clientDirectory.map((entry) => (
                                                        <option key={entry.id} value={entry.id}>{entry.name}</option>
                                                    ))}
                                                </select>
                                                {selectedClientId && (
                                                    <button
                                                        type="button"
                                                        className="sub-section-toggle-btn"
                                                        onClick={handleDeleteSavedClient}
                                                        title={language === "en" ? "Remove this client" : "Supprimer ce client"}
                                                        style={{ padding: "2px 8px" }}
                                                    >✕</button>
                                                )}
                                            </div>
                                        )}
                                        <input className="sub-doc-input sub-doc-input--name" type="text" value={clientName} onChange={(e) => { setClientName(e.target.value); setSelectedClientId(""); }} placeholder={tx("Nom du client")} />
                                        <input className="sub-doc-input" type="text" value={clientAddress} onChange={(e) => setClientAddress(e.target.value)} placeholder={tx("Adresse")} />
                                        <div className="sub-doc-row">
                                            <input className="sub-doc-input" type="tel" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} placeholder={tx("Téléphone")} />
                                            <input className="sub-doc-input" type="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} placeholder={tx("Courriel")} />
                                        </div>
                                        <div className="sub-doc-row no-print" style={{ alignItems: "center", gap: 8, marginTop: 4 }}>
                                            <button
                                                type="button"
                                                className="sub-section-toggle-btn"
                                                onClick={handleSaveCurrentClient}
                                                style={{ padding: "3px 10px", fontSize: "0.72rem" }}
                                            >
                                                {language === "en" ? "💾 Save client" : "💾 Enregistrer client"}
                                            </button>
                                            {clientFeedback && (
                                                <span style={{ fontSize: "0.72rem", color: "rgba(251,191,36,0.85)" }}>{clientFeedback}</span>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                                <tr className="sub-info-spacer"><td colSpan={2}></td></tr>
                                <tr>
                                    <td className="sub-info-label">{tx("Objet")}</td>
                                    <td className="sub-info-value">
                                        <input className="sub-doc-input sub-doc-input--name" type="text" value={projectDescription} onChange={(e) => setProjectDescription(e.target.value)} placeholder={tx("Type de rénovation")} />
                                        <input className="sub-doc-input" type="text" value={projectAddress} onChange={(e) => setProjectAddress(e.target.value)} placeholder={tx("Adresse des travaux")} />
                                    </td>
                                </tr>
                                {showDimensions && (
                                    <tr>
                                        <td className="sub-info-label">{language === "en" ? "Dimensions" : "Dimensions"}</td>
                                        <td className="sub-info-value">
                                            <div className="sub-doc-dim-row">
                                                <input
                                                    className="sub-doc-input sub-doc-input--dim"
                                                    type="number"
                                                    min="0"
                                                    step="0.5"
                                                    value={roomLength}
                                                    onChange={(e) => setRoomLength(e.target.value)}
                                                    placeholder={language === "en" ? "L" : "L"}
                                                />
                                                <span className="sub-doc-dim-x">×</span>
                                                <input
                                                    className="sub-doc-input sub-doc-input--dim"
                                                    type="number"
                                                    min="0"
                                                    step="0.5"
                                                    value={roomWidth}
                                                    onChange={(e) => setRoomWidth(e.target.value)}
                                                    placeholder={language === "en" ? "W" : "l"}
                                                />
                                                <span className="sub-doc-dim-x">×</span>
                                                <input
                                                    className="sub-doc-input sub-doc-input--dim"
                                                    type="number"
                                                    min="0"
                                                    step="0.5"
                                                    value={roomHeight}
                                                    onChange={(e) => setRoomHeight(e.target.value)}
                                                    placeholder={language === "en" ? "H" : "H"}
                                                />
                                                <span className="sub-doc-dim-unit">{language === "en" ? "ft" : "pi"}</span>
                                                {dimensionsInfo.sqft > 0 && (
                                                    <span className="sub-doc-dim-area">
                                                        ≈ {dimensionsInfo.sqft.toFixed(1)} {language === "en" ? "sq.ft." : "pi²"}
                                                        {dimensionsInfo.wallSqft > 0 && (
                                                            <span className="sub-doc-dim-walls"> · {language === "en" ? "walls" : "murs"} {dimensionsInfo.wallSqft} {language === "en" ? "sq.ft." : "pi²"}</span>
                                                        )}
                                                    </span>
                                                )}
                                                <select
                                                    className="sub-doc-tier-select no-print"
                                                    value={qualityTier}
                                                    onChange={(e) => setQualityTier(e.target.value)}
                                                    title={language === "en" ? "Finish level — drives the auto market range" : "Niveau de finition — détermine la fourchette marché automatique"}
                                                >
                                                    <option value="economy">{language === "en" ? "Economy" : "Économique"}</option>
                                                    <option value="mid">{language === "en" ? "Mid-range" : "Milieu de gamme"}</option>
                                                    <option value="premium">{language === "en" ? "Premium" : "Haut de gamme"}</option>
                                                    <option value="luxury">{language === "en" ? "Luxury" : "Luxe"}</option>
                                                </select>
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                    <div className="sub-doc-header-right">
                        <div className="sub-doc-contact-block">
                            <input className="sub-doc-input sub-doc-input--contact" type="text" value={contractorAddress} onChange={(e) => setContractorAddress(e.target.value)} placeholder={tx("Adresse")} />
                            <input className="sub-doc-input sub-doc-input--contact" type="email" value={contractorEmail} onChange={(e) => setContractorEmail(e.target.value)} placeholder={tx("Courriel")} />
                            <input className="sub-doc-input sub-doc-input--contact" type="tel" value={contractorPhone} onChange={(e) => setContractorPhone(e.target.value)} placeholder={tx("Téléphone")} />
                            <div className="sub-doc-row no-print" style={{ alignItems: "center", gap: 6 }}>
                                <input
                                    className="sub-doc-input sub-doc-input--contact"
                                    type="text"
                                    value={contractorRbq}
                                    onChange={(e) => setContractorRbq(e.target.value)}
                                    placeholder={language === "en" ? "RBQ licence" : "Licence RBQ"}
                                    style={{ flex: 1 }}
                                />
                                <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "0.7rem", color: "rgba(148,163,184,0.85)", whiteSpace: "nowrap", cursor: "pointer" }}>
                                    <input type="checkbox" checked={showRbq} onChange={(e) => setShowRbq(e.target.checked)} />
                                    {language === "en" ? "Show" : "Afficher"}
                                </label>
                            </div>
                            {showRbq && contractorRbq && <span className="sub-doc-rbq">RBQ {contractorRbq}</span>}
                            {onSaveCompanyProfile && (
                                <div className="sub-doc-row no-print" style={{ alignItems: "center", gap: 8, marginTop: 4 }}>
                                    <button
                                        type="button"
                                        className="sub-section-toggle-btn"
                                        onClick={handleSaveContractorDefaults}
                                        style={{ padding: "3px 10px", fontSize: "0.72rem" }}
                                        title={language === "en" ? "Use these contact details for every future submission" : "Utiliser ces coordonnées pour toutes mes soumissions"}
                                    >
                                        {language === "en" ? "💾 Save as my defaults" : "💾 Enregistrer comme mes coordonnées"}
                                    </button>
                                    {contractorFeedback && (
                                        <span style={{ fontSize: "0.72rem", color: "rgba(251,191,36,0.85)" }}>{contractorFeedback}</span>
                                    )}
                                </div>
                            )}
                            <input
                                className="sub-doc-input sub-doc-input--contact no-print"
                                type="url"
                                value={contractorReviewUrl}
                                onChange={(e) => setContractorReviewUrl(e.target.value)}
                                placeholder={language === "en" ? "Google review URL (https://g.page/r/…)" : "Lien avis Google (https://g.page/r/…)"}
                            />
                            <GoogleReviewQrBlock url={contractorReviewUrl} language={language} />
                        </div>
                    </div>
                </div>

                {/* Descriptif des travaux */}
                <div className="sub-doc-work-section">
                    {/* ── Value banner (#2 wow) — 3 stat tiles giving the project at-a-glance ── */}
                    {showValueBanner && (workDuration || materialCount > 0 || valueGuarantee) && (
                        <div className="sub-value-banner" style={{ "--t-primary": primaryColor, "--t-accent": accentColor }}>
                            {workDuration && (
                                <div className="sub-value-stat">
                                    <span className="sub-value-stat-icon" aria-hidden="true">⏱</span>
                                    <span className="sub-value-stat-num">{workDuration}</span>
                                    <span className="sub-value-stat-label">{language === "en" ? "Estimated duration" : "Durée estimée"}</span>
                                </div>
                            )}
                            {materialCount > 0 && (
                                <div className="sub-value-stat">
                                    <span className="sub-value-stat-icon" aria-hidden="true">✦</span>
                                    <span className="sub-value-stat-num">{materialCount}</span>
                                    <span className="sub-value-stat-label">{language === "en" ? "Curated materials" : "Matériaux sélectionnés"}</span>
                                </div>
                            )}
                            {valueGuarantee && (
                                <div className="sub-value-stat">
                                    <span className="sub-value-stat-icon" aria-hidden="true">✓</span>
                                    <span className="sub-value-stat-num">{valueGuarantee}</span>
                                    <span className="sub-value-stat-label">{language === "en" ? "Workmanship warranty" : "Garantie main-d'œuvre"}</span>
                                </div>
                            )}
                        </div>
                    )}
                    {/* ── Auto-pitch (#21) — personalised intro paragraph above the work description ── */}
                    {derivedPitch && (
                        <p
                            className="sub-doc-pitch"
                            contentEditable
                            suppressContentEditableWarning
                            spellCheck
                            data-placeholder={derivedPitch}
                            onBlur={(e) => {
                                const next = e.currentTarget.innerText.trim();
                                // Only persist when the user actually changed it; empty
                                // value clears the override so the auto-pitch comes back.
                                if (next === "") {
                                    setPitchOverride("");
                                } else if (next !== derivedPitch) {
                                    setPitchOverride(next);
                                }
                            }}
                            title={language === "en" ? "Click to edit this introduction" : "Cliquez pour modifier cette introduction"}
                        >
                            {derivedPitch}
                        </p>
                    )}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                        <p className="sub-doc-section-label" style={{ margin: 0 }}>{tx("Descriptif des travaux")}</p>
                        <button
                            type="button"
                            className="sub-doc-generate-btn"
                            onClick={() => {
                                /* Recalcule un BOM frais à partir du plan courant
                                 * (jamais snapshot) puis convertit en HTML
                                 * d'instructions d'installation. Si la zone
                                 * contient déjà du texte, on demande confirmation
                                 * avant de remplacer ; sinon on remplit. */
                                let materials = [];
                                let rooms = [];
                                let plannerFloorLevel = "";
                                if (submissionPlan) {
                                    try {
                                        const freshBom = computeBomFromPlan(submissionPlan, language);
                                        if (freshBom && Array.isArray(freshBom.materials)) materials = freshBom.materials;
                                    } catch (err) {
                                        console.warn("[Submission] computeBomFromPlan failed:", err);
                                    }
                                    rooms = Array.isArray(submissionPlan.rooms) ? submissionPlan.rooms : [];
                                    plannerFloorLevel = typeof submissionPlan.plannerFloorLevel === "string" ? submissionPlan.plannerFloorLevel : "";
                                }
                                if (materials.length === 0 && Array.isArray(activeEstimate?.bomResult?.materials)) {
                                    materials = activeEstimate.bomResult.materials;
                                }
                                const html = generateInstallationGuideHtml({ materials, rooms, plannerFloorLevel, language });
                                if (!html) {
                                    window.alert(language === "en"
                                        ? "No BOM material found in the plan. Add rooms/scopes first."
                                        : "Aucun matériau trouvé dans le métré du plan. Ajoutez d'abord des pièces / postes.");
                                    return;
                                }
                                const existing = String(workDescription || "").replace(/<[^>]+>/g, "").trim();
                                if (existing.length > 0) {
                                    const ok = window.confirm(language === "en"
                                        ? "Replace the current work description with the BOM-generated one? (Your current text will be lost.)"
                                        : "Remplacer le descriptif actuel par celui généré à partir du métré ? (Le texte actuel sera perdu.)");
                                    if (!ok) return;
                                }
                                setWorkDescription(html);
                            }}
                            title={language === "en"
                                ? "Generate the installation methodology from the plan BOM"
                                : "Générer le descriptif d'installation à partir du métré du plan"}
                            style={{
                                padding: "6px 12px",
                                fontSize: 12,
                                fontWeight: 600,
                                background: "linear-gradient(135deg, #1f2937 0%, #374151 100%)",
                                color: "#fbbf24",
                                border: "1px solid #fbbf24",
                                borderRadius: 6,
                                cursor: "pointer",
                                whiteSpace: "nowrap"
                            }}
                        >
                            {language === "en" ? "⚙ Generate from BOM" : "⚙ Générer depuis le métré"}
                        </button>
                    </div>
                    <RichTextArea
                        className="sub-doc-work-rich"
                        value={workDescription}
                        onChange={setWorkDescription}
                        placeholder={tx("Décrivez les travaux à réaliser : portée, méthodes, matériaux prévus, zones touchées, etc.")}
                        minHeight={140}
                    />
                </div>

                {/* Line items table */}
                {showPhotos && (
                    <div className="sub-photos-section">
                        <p className="sub-section-eyebrow">{tx("Photos du projet")}</p>
                        <div className="sub-photos-montage">
                            <PhotoSlot label={tx("Avant")}    dataUrl={beforePhoto}  onChange={setBeforePhoto}  slotClass="sub-photo-slot--avant" />
                            <PhotoSlot label={tx("Avant 2")}  dataUrl={beforePhoto2} onChange={setBeforePhoto2} slotClass="sub-photo-slot--avant" />
                            <PhotoSlot label={tx("Après")}    dataUrl={afterPhoto}   onChange={setAfterPhoto}   slotClass="sub-photo-slot--apres" />
                            <PhotoSlot label={tx("Après 2")}  dataUrl={afterPhoto2}  onChange={setAfterPhoto2}  slotClass="sub-photo-slot--apres" />
                            <PhotoSlot label={tx("Plan 1")}   dataUrl={planPhoto1}   onChange={setPlanPhoto1}   slotClass="sub-photo-slot--plan1" />
                            <PhotoSlot label={tx("Plan 2")}   dataUrl={planPhoto2}   onChange={setPlanPhoto2}   slotClass="sub-photo-slot--plan2" />
                            <PhotoSlot label={tx("Plan 3")}   dataUrl={planPhoto3}   onChange={setPlanPhoto3}   slotClass="sub-photo-slot--plan3" />
                        </div>
                    </div>
                )}

                {showShareQr && (
                    <ShareQrBlock
                        url={shareLinkUrl}
                        label={shareLinkLabel}
                        onUrlChange={setShareLinkUrl}
                        onLabelChange={setShareLinkLabel}
                        language={language}
                    />
                )}

                {/* Line items table */}
                <div className="sub-doc-table-wrapper">
                    <table className="sub-table">
                        <thead>
                            <tr className="sub-table-head-row">
                                <th className="sub-th sub-th--desc">{tx("Description")}</th>
                                {showDetailedPrices && <>
                                    <th className="sub-th sub-th--qty">{tx("Qté")}</th>
                                    <th className="sub-th sub-th--unit">{tx("Unité")}</th>
                                    <th className="sub-th sub-th--price">{tx("Prix unitaire")}</th>
                                </>}
                                <th className="sub-th sub-th--total">{tx("Total")}</th>
                                {showDetailedPrices && <th className="sub-th sub-th--actions no-print"></th>}
                            </tr>
                        </thead>

                        {showDetailedPrices ? (
                            <>
                                <LineSection
                                    sectionKey="labor"
                                    label={language === "en" ? "Labour" : "Main-d'œuvre"}
                                    lines={lines.labor}
                                    dispatch={dispatch}
                                    language={language}
                                    computeOptionBillTotal={computeOptionBillTotal}
                                    taxesIncluded={taxesIncluded}
                                    extraCategories={extraCategories.labor}
                                    onAddCategory={addLineCategory}
                                    onRemoveCategory={removeLineCategory}
                                />

                                <LineSection
                                    sectionKey="material"
                                    label={language === "en" ? "Materials" : "Matériaux"}
                                    lines={lines.material}
                                    dispatch={dispatch}
                                    language={language}
                                    computeOptionBillTotal={computeOptionBillTotal}
                                    taxesIncluded={taxesIncluded}
                                    extraCategories={extraCategories.material}
                                    onAddCategory={addLineCategory}
                                    onRemoveCategory={removeLineCategory}
                                />

                                {lines.misc.length > 0 && (
                                    <LineSection
                                        sectionKey="misc"
                                        label={language === "en" ? "Supplements" : "Suppléments"}
                                        lines={lines.misc}
                                        dispatch={dispatch}
                                        language={language}
                                        computeOptionBillTotal={computeOptionBillTotal}
                                        taxesIncluded={taxesIncluded}
                                        extraCategories={extraCategories.misc}
                                        onAddCategory={addLineCategory}
                                        onRemoveCategory={removeLineCategory}
                                    />
                                )}

                                {/* Section subtotals (shown only in detailed mode) */}
                                <tbody className="sub-subtotals-body">
                                    <tr className="sub-subtotal-row">
                                        <td colSpan={4} className="sub-subtotal-label">{tx("Sous-total main-d'œuvre")}</td>
                                        <td className="sub-subtotal-value">{formatCAD(laborTotal)}</td>
                                        <td className="no-print"></td>
                                    </tr>
                                    <tr className="sub-subtotal-row">
                                        <td colSpan={4} className="sub-subtotal-label">{tx("Sous-total matériaux")}</td>
                                        <td className="sub-subtotal-value">{formatCAD(materialTotal)}</td>
                                        <td className="no-print"></td>
                                    </tr>
                                    {miscTotal > 0 && (
                                        <tr className="sub-subtotal-row">
                                            <td colSpan={4} className="sub-subtotal-label">{tx("Suppléments")}</td>
                                            <td className="sub-subtotal-value">{formatCAD(miscTotal)}</td>
                                            <td className="no-print"></td>
                                        </tr>
                                    )}
                                </tbody>
                            </>
                        ) : (
                            /* Summary mode: one row per category */
                            <tbody className="sub-summary-body">
                                <tr className="sub-summary-row">
                                    <td className="sub-cell sub-cell--desc sub-summary-label">
                                        {language === "en" ? "Labour" : "Main-d'œuvre"}
                                    </td>
                                    <td className="sub-cell sub-cell--total sub-summary-value">{formatCAD(laborTotal)}</td>
                                </tr>
                                <tr className="sub-summary-row">
                                    <td className="sub-cell sub-cell--desc sub-summary-label">
                                        {language === "en" ? "Materials" : "Matériaux"}
                                    </td>
                                    <td className="sub-cell sub-cell--total sub-summary-value">{formatCAD(materialTotal)}</td>
                                </tr>
                                {miscTotal > 0 && (
                                    <tr className="sub-summary-row">
                                        <td className="sub-cell sub-cell--desc sub-summary-label">
                                            {language === "en" ? "Supplements" : "Suppléments"}
                                        </td>
                                        <td className="sub-cell sub-cell--total sub-summary-value">{formatCAD(miscTotal)}</td>
                                    </tr>
                                )}
                            </tbody>
                        )}

                        {/* Grand totals */}
                        <tfoot className="sub-totals-foot">
                            {hasDiscount && (
                                <>
                                    <tr className="sub-total-row sub-total-row--gross">
                                        <td colSpan={showDetailedPrices ? 4 : 1} className="sub-total-label">{language === "en" ? "Subtotal before discount" : "Sous-total avant escompte"}</td>
                                        <td className="sub-total-value sub-total-value--gross-strike">{formatCAD(subtotalGross)}</td>
                                        {showDetailedPrices && <td className="no-print"></td>}
                                    </tr>
                                    <tr className="sub-total-row sub-total-row--discount">
                                        <td colSpan={showDetailedPrices ? 4 : 1} className="sub-total-label sub-total-label--discount">{language === "en" ? "Contractor discount" : "Escompte entrepreneur"}</td>
                                        <td className="sub-total-value sub-total-value--discount">−{formatCAD(discountAmount)}</td>
                                        {showDetailedPrices && <td className="no-print"></td>}
                                    </tr>
                                </>
                            )}
                            <tr className="sub-total-row sub-total-row--subtotal">
                                <td colSpan={showDetailedPrices ? 4 : 1} className="sub-total-label">{hasDiscount ? (language === "en" ? "Subtotal after discount" : "Sous-total après escompte") : tx("Sous-total")}</td>
                                <td className="sub-total-value">{formatCAD(subtotal)}</td>
                                {showDetailedPrices && <td className="no-print"></td>}
                            </tr>
                            {taxesIncluded && (
                                <>
                                    <tr className="sub-total-row sub-total-row--tax">
                                        <td colSpan={showDetailedPrices ? 4 : 1} className="sub-total-label">TPS (5%)</td>
                                        <td className="sub-total-value">{formatCAD(tps)}</td>
                                        {showDetailedPrices && <td className="no-print"></td>}
                                    </tr>
                                    <tr className="sub-total-row sub-total-row--tax">
                                        <td colSpan={showDetailedPrices ? 4 : 1} className="sub-total-label">TVQ (9,975%)</td>
                                        <td className="sub-total-value">{formatCAD(tvq)}</td>
                                        {showDetailedPrices && <td className="no-print"></td>}
                                    </tr>
                                </>
                            )}
                            <tr className="sub-total-row sub-total-row--grand">
                                <td colSpan={showDetailedPrices ? 4 : 1} className="sub-total-label">{language === "en" ? "TOTAL DUE" : "TOTAL"}</td>
                                <td className="sub-total-value sub-total-value--grand">{formatCAD(grandTotal)}</td>
                                {showDetailedPrices && <td className="no-print"></td>}
                            </tr>
                            {hasAnyOptions && (subtotalMin !== subtotalMax) && (
                                <>
                                    <tr className="sub-total-row sub-total-row--range">
                                        <td colSpan={showDetailedPrices ? 6 : 2} className="sub-total-range-cell">
                                            <span className="sub-total-label sub-total-label--range">
                                                {language === "en" ? "Range without taxes" : "Fourchette avant taxes"}
                                            </span>
                                            <span className="sub-total-value sub-total-value--range">
                                                {language === "en" ? "from " : "de "}{formatCAD(subtotalMin)}{language === "en" ? " to " : " à "}{formatCAD(subtotalMax)}
                                            </span>
                                        </td>
                                    </tr>
                                    <tr className="sub-total-row sub-total-row--range">
                                        <td colSpan={showDetailedPrices ? 6 : 2} className="sub-total-range-cell">
                                            <span className="sub-total-label sub-total-label--range">
                                                {language === "en" ? "Range with taxes" : "Fourchette avec taxes"}
                                            </span>
                                            <span className="sub-total-value sub-total-value--range">
                                                {language === "en" ? "from " : "de "}{formatCAD(grandTotalMin)}{language === "en" ? " to " : " à "}{formatCAD(grandTotalMax)}
                                            </span>
                                        </td>
                                    </tr>
                                    <tr className="sub-total-row sub-total-row--hint">
                                        <td colSpan={showDetailedPrices ? 5 : 2} className="sub-total-hint">
                                            {language === "en"
                                                ? "Range varies according to the options you select. The total above reflects the currently selected options."
                                                : "Fourchette selon les options choisies. Le total ci-dessus reflète les options présentement sélectionnées."}
                                        </td>
                                    </tr>
                                </>
                            )}
                            {hasAnyOptions && (subtotalMin === subtotalMax) && (
                                <tr className="sub-total-row sub-total-row--hint">
                                    <td colSpan={showDetailedPrices ? 5 : 2} className="sub-total-hint">
                                        {language === "en"
                                            ? "Total based on the currently selected option. See \"Total per option\" below for each scenario."
                                            : "Total selon l'option présentement choisie. Voir « Total selon l'option choisie » ci-dessous pour chaque scénario."}
                                    </td>
                                </tr>
                            )}
                        </tfoot>
                    </table>
                </div>

                {/* ── Savings callout (#19) — turns the line discount into a sales argument ── */}
                {hasDiscount && discountAmount > 0 && (
                    <div className="sub-savings-callout">
                        <div className="sub-savings-icon" aria-hidden="true">★</div>
                        <div className="sub-savings-body">
                            <span className="sub-savings-label">
                                {language === "en" ? "You save" : "Vous économisez"}
                            </span>
                            <span className="sub-savings-amount">{formatCAD(discountAmount)}</span>
                            <span className="sub-savings-note">
                                {language === "en"
                                    ? "thanks to our preferred-merchant pricing already applied to this quote."
                                    : "grâce à nos tarifs préférentiels marchands déjà appliqués à cette soumission."}
                            </span>
                        </div>
                    </div>
                )}

                {/* ── Budget priorities card — shows potential savings if the
                    client picks the cheapest option on every multi-option line.
                    Empowers the client to negotiate priorities within budget. */}
                {hasAnyOptions && grandTotalMin > 0 && grandTotalMin < grandTotal && (
                    <div className="sub-budget-priorities-card">
                        <div className="sub-budget-priorities-icon" aria-hidden="true">◆</div>
                        <div className="sub-budget-priorities-body">
                            <div className="sub-budget-priorities-title">
                                {language === "en"
                                    ? "Choose your priorities according to your budget"
                                    : "Choisissez vos priorités selon votre budget"}
                            </div>
                            <div className="sub-budget-priorities-line">
                                <span className="sub-budget-priorities-label">
                                    {language === "en"
                                        ? "By picking the most affordable option on every choice, you can save up to"
                                        : "En choisissant l'option la plus abordable à chaque décision, vous pouvez économiser jusqu'à"}
                                </span>
                                <span className="sub-budget-priorities-amount">{formatCAD(grandTotal - grandTotalMin)}</span>
                            </div>
                            <div className="sub-budget-priorities-range">
                                {language === "en"
                                    ? <>Entry-level scenario: <strong>{formatCAD(grandTotalMin)}</strong> · Currently selected: <strong>{formatCAD(grandTotal)}</strong></>
                                    : <>Scénario économique : <strong>{formatCAD(grandTotalMin)}</strong> · Sélection actuelle : <strong>{formatCAD(grandTotal)}</strong></>}
                            </div>
                            <div className="sub-budget-priorities-note">
                                {language === "en"
                                    ? "You decide where to invest more (premium materials, signature finishes) and where to keep things simple. Discuss your priorities with us — every line is adjustable."
                                    : "C'est vous qui décidez où investir davantage (matériaux haut de gamme, finitions signatures) et où rester simple. Parlons de vos priorités — chaque ligne reste ajustable."}
                            </div>
                        </div>
                    </div>
                )}

                {/* ── Market benchmark (#17) — situates this quote in the local market range ── */}
                {(() => {
                    // Manual inputs override the auto suggestion. If user left them blank
                    // and dimensions are filled, use suggested range so it shows automatically.
                    const manualLow = Number(marketLow) || 0;
                    const manualHigh = Number(marketHigh) || 0;
                    const useManual = manualLow > 0 && manualHigh > manualLow;
                    const lowN = useManual ? manualLow : (suggestedMarketRange?.low || 0);
                    const highN = useManual ? manualHigh : (suggestedMarketRange?.high || 0);
                    if (lowN <= 0 || highN <= lowN) return null;
                    const myValue = subtotal;
                    const range = highN - lowN;
                    // Clamp marker so a quote way below low or above high stays visible.
                    const pos = Math.max(0, Math.min(100, ((myValue - lowN) / range) * 100));
                    const isUnderMarket = myValue < lowN;
                    const isOverMarket = myValue > highN;
                    const underAmount = Math.max(0, lowN - myValue);
                    const underPercent = lowN > 0 ? Math.round((underAmount / lowN) * 100) : 0;
                    const sourceLabel = useManual
                        ? (marketRegion ? `${language === "en" ? "Local market" : "Marché local"} — ${marketRegion}` : (language === "en" ? "Local market range" : "Fourchette du marché local"))
                        : (suggestedMarketRange?.label || "");
                    const perSqftLine = !useManual && suggestedMarketRange && dimensionsInfo.sqft > 0
                        ? (language === "en"
                            ? `Based on ${dimensionsInfo.sqft.toFixed(0)} sq.ft. × $${suggestedMarketRange.perSqftLow}–$${suggestedMarketRange.perSqftHigh}/sq.ft. (Quebec mid-market 2024-2026 benchmark, taxes incl.)`
                            : `Basé sur ${dimensionsInfo.sqft.toFixed(0)} pi² × ${suggestedMarketRange.perSqftLow} $–${suggestedMarketRange.perSqftHigh} $/pi² (repère Québec milieu de gamme 2024-2026, taxes incluses)`)
                        : null;
                    return (
                        <div className="sub-market-section">
                            <p className="sub-section-eyebrow">
                                {language === "en" ? "Market positioning" : "Positionnement marché"}
                                {sourceLabel ? ` — ${sourceLabel}` : ""}
                            </p>
                            {perSqftLine && (
                                <p className="sub-market-source">{perSqftLine}</p>
                            )}
                            <div className="sub-market-bar-wrap">
                                <div className="sub-market-marker-stage">
                                    <div className="sub-market-marker" style={{ "--sub-market-marker-left": `${pos}%` }}>
                                        <span className="sub-market-marker-label">{language === "en" ? "Your project" : "Votre projet"}</span>
                                        <span className="sub-market-marker-value">{formatCAD(myValue)}</span>
                                        <span className="sub-market-marker-dot" />
                                    </div>
                                </div>
                                <div className="sub-market-bar">
                                    <div className="sub-market-bar-fill" />
                                </div>
                                <div className="sub-market-bar-axis">
                                    <span>{formatCAD(lowN)}</span>
                                    <span className="sub-market-bar-mid">{language === "en" ? "Local average range" : "Fourchette du marché local"}</span>
                                    <span>{formatCAD(highN)}</span>
                                </div>
                            </div>
                            {(isUnderMarket || isOverMarket) && (
                                <p className="sub-market-callout">
                                    {isUnderMarket
                                        ? (language === "en"
                                            ? `✦ Your quote sits ${formatCAD(underAmount)} below the local market floor for a project of this size, or about ${underPercent}% under the typical range — strong value proposition.`
                                            : `✦ Votre soumission se situe à ${formatCAD(underAmount)} sous le seuil bas du marché local pour un projet de cette ampleur, soit environ ${underPercent} % sous la fourchette typique — argument de valeur fort.`)
                                        : (language === "en"
                                            ? "Your quote is above the typical mid-range — premium positioning justified by the selected materials/scope."
                                            : "Votre soumission se situe au-dessus du milieu de gamme typique — positionnement premium justifié par les matériaux/portée sélectionnés.")}
                                </p>
                            )}
                        </div>
                    );
                })()}
                {subtotal > 0 && (
                    <BudgetBreakdownChart
                        laborTotal={laborTotal}
                        materialTotal={materialTotal}
                        miscTotal={miscTotal}
                        subtotal={subtotal}
                        language={language}
                        primaryColor={primaryColor}
                        accentColor={accentColor}
                    />
                )}

                {/* Per-option breakdown — for each line that has alternative
                    quotes, show every option with the resulting grand total
                    if that option were chosen (other lines stay as currently
                    selected). Click an option to switch the selection. */}
                {optionBreakdowns.length > 0 && (
                    <div className="sub-scenarios-section">
                        <p className="sub-section-eyebrow">
                            {language === "en"
                                ? "Price options & impact on total"
                                : "Options de prix et impact sur le total"}
                        </p>
                        <p className="sub-scenarios-guidance">
                            {language === "en"
                                ? `${optionBreakdowns.length} line${optionBreakdowns.length > 1 ? "s" : ""} offer${optionBreakdowns.length > 1 ? "" : "s"} alternatives. Each card shows the final ${taxesIncluded ? "incl. tax " : ""}total if that option is picked — other lines stay on their currently-selected price. Tap an option to switch.`
                                : `${optionBreakdowns.length} ligne${optionBreakdowns.length > 1 ? "s" : ""} offre${optionBreakdowns.length > 1 ? "nt" : ""} des alternatives. Chaque carte montre le total final ${taxesIncluded ? "taxes incluses " : ""}si l'option est choisie — les autres lignes gardent leur prix actuel. Cliquez sur une option pour la sélectionner.`}
                        </p>
                        <div className="sub-option-breakdowns">
                            {optionBreakdowns.map((br) => {
                                // figure out which section this line belongs to so we can dispatch SELECT_PRICE_OPTION
                                const sectionKey = lines.labor.some((l) => l.id === br.lineId)
                                    ? "labor"
                                    : lines.material.some((l) => l.id === br.lineId)
                                        ? "material"
                                        : "misc";
                                return (
                                    <div key={br.lineId} className="sub-option-breakdown-card">
                                        <div className="sub-option-breakdown-header">
                                            <span className="sub-option-breakdown-title">{br.description}</span>
                                            <span className="sub-option-breakdown-meta">
                                                {br.qty} {br.unit}
                                            </span>
                                        </div>
                                        <div className="sub-option-breakdown-grid">
                                            {br.options.map((row) => {
                                                const tags = [];
                                                if (br.options.length > 1 && row.id === br.cheapestId) {
                                                    tags.push(language === "en" ? "Most economical" : "Le plus économique");
                                                }
                                                if (br.options.length > 1 && row.id === br.priciestId && br.cheapestId !== br.priciestId) {
                                                    tags.push(language === "en" ? "Premium" : "Le plus haut de gamme");
                                                }
                                                return (
                                                    <button
                                                        key={row.id}
                                                        type="button"
                                                        className={`sub-option-pill${row.isSelected ? " sub-option-pill--selected" : ""}`}
                                                        onClick={() => dispatch({ type: "SELECT_PRICE_OPTION", section: sectionKey, id: br.lineId, optionId: row.id })}
                                                        title={row.isSelected
                                                            ? (language === "en" ? "Currently selected" : "Option actuellement sélectionnée")
                                                            : (language === "en" ? "Click to select this option" : "Cliquer pour sélectionner cette option")}
                                                    >
                                                        <span className="sub-option-pill-selection-box" aria-hidden="true">
                                                            {row.isSelected && (
                                                                <span className="sub-option-pill-selection-check no-print">✓</span>
                                                            )}
                                                        </span>
                                                        <div className="sub-option-pill-row sub-option-pill-row--head">
                                                            <span className="sub-option-pill-num">{`Option ${row.optionNum}`}</span>
                                                        </div>
                                                        {row.label && row.label !== `Option ${row.optionNum}` && (
                                                            <p className="sub-option-pill-label">{row.label}</p>
                                                        )}
                                                        <div className="sub-option-pill-row">
                                                            <span className="sub-option-pill-key">{tx("Prix unitaire")}</span>
                                                            <span className="sub-option-pill-val">{formatCAD(row.unitPrice)}</span>
                                                        </div>
                                                        {br.qty !== 1 && (
                                                            <div className="sub-option-pill-row">
                                                                <span className="sub-option-pill-key">{language === "en" ? "Line subtotal" : "Sous-total ligne"}</span>
                                                                <span className="sub-option-pill-val">{formatCAD(row.lineTotal)}</span>
                                                            </div>
                                                        )}
                                                        <div className="sub-option-pill-row sub-option-pill-row--grand">
                                                            <span className="sub-option-pill-key">{taxesIncluded
                                                                ? (language === "en" ? "Project total (incl. tax)" : "Total projet (taxes incl.)")
                                                                : (language === "en" ? "Project total" : "Total du projet")}</span>
                                                            <span className="sub-option-pill-grand">{formatCAD(row.grandTotal)}</span>
                                                        </div>
                                                        {tags.length > 0 && (
                                                            <div className="sub-option-pill-tags">
                                                                {tags.map((t, i) => (
                                                                    <span key={i} className="sub-option-pill-tag">{t}</span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Selected materials board */}
                {showMaterials && (() => {
                    const UNGROUPED_LABEL = language === "en" ? "Other materials" : "Autres matériaux";
                    const groupsMap = new Map();
                    const ensureGroup = (label) => {
                        if (!groupsMap.has(label)) groupsMap.set(label, []);
                        return groupsMap.get(label);
                    };
                    materialRows.forEach((row) => {
                        const trade = String(materialTradeAssignments[row.id] || "").trim();
                        ensureGroup(trade || UNGROUPED_LABEL).push(row);
                    });
                    // Make sure user-added trades show even when empty
                    materialTradeOrder.forEach((label) => ensureGroup(label));

                    const orderedTrades = [];
                    materialTradeOrder.forEach((label) => {
                        if (groupsMap.has(label) && !orderedTrades.includes(label)) orderedTrades.push(label);
                    });
                    Array.from(groupsMap.keys()).forEach((label) => {
                        if (label !== UNGROUPED_LABEL && !orderedTrades.includes(label)) orderedTrades.push(label);
                    });
                    if (groupsMap.has(UNGROUPED_LABEL)) orderedTrades.push(UNGROUPED_LABEL);

                    const tradeSuggestions = Array.from(new Set([
                        ...materialTradeOrder,
                        ...(language === "en"
                            ? ["Plumbing", "Electrical", "Tile installation", "Cabinetry", "Painting", "Demolition", "Carpentry", "Drywall", "Flooring"]
                            : ["Plomberie", "Électricité", "Pose de céramique", "Ébénisterie", "Peinture", "Démolition", "Menuiserie", "Gypse", "Plancher"])
                    ].filter(Boolean)));
                    const tradeListId = "sub-trade-suggestions";

                    return (
                        <div className="sub-materials-section">
                            <div className="sub-materials-section-header no-print">
                                <p className="sub-section-eyebrow">
                                    {language === "en" ? "Selected Materials" : "Matériaux sélectionnés"}
                                </p>
                                <button
                                    type="button"
                                    className="sub-materials-library-btn"
                                    onClick={() => setShowLibrary(true)}
                                    title={language === "en" ? "Browse your saved materials" : "Parcourir tes matériaux enregistrés"}
                                >
                                    📚 {language === "en" ? "Material library" : "Bibliothèque"}
                                </button>
                                <button
                                    type="button"
                                    className="sub-materials-cleanup-btn"
                                    onClick={() => {
                                        const confirmMsg = language === "en"
                                            ? "Clean up duplicate materials and remove items without a price? Photos will be preserved on the kept item."
                                            : "Nettoyer les doublons et retirer les items sans prix ? Les photos seront conservées sur l'item gardé.";
                                        if (window.confirm(confirmMsg)) cleanDuplicateMaterials();
                                    }}
                                    title={language === "en" ? "Remove duplicates, keep only items with prices, preserve photos" : "Retirer doublons et items sans prix, garder les photos"}
                                >
                                    🧹 {language === "en" ? "Clean up duplicates" : "Nettoyer doublons"}
                                </button>
                                <div className="sub-materials-add-category-row">
                                    <input
                                        type="text"
                                        className="sub-materials-add-category-input"
                                        list={tradeListId}
                                        value={newCategoryDraft}
                                        placeholder={language === "en" ? "New category (e.g. Plumbing)" : "Nouvelle catégorie (ex. Plomberie)"}
                                        onChange={(e) => setNewCategoryDraft(e.target.value)}
                                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCategoryFromDraft(); } }}
                                    />
                                    <button
                                        type="button"
                                        className="sub-materials-add-trade-btn"
                                        onClick={addCategoryFromDraft}
                                        disabled={!newCategoryDraft.trim()}
                                    >
                                        {language === "en" ? "+ Add category" : "+ Ajouter une catégorie"}
                                    </button>
                                </div>
                            </div>
                            <p className="sub-section-eyebrow print-only">
                                {language === "en" ? "Selected Materials" : "Matériaux sélectionnés"}
                            </p>
                            <datalist id={tradeListId}>
                                {tradeSuggestions.map((suggestion) => (
                                    <option key={suggestion} value={suggestion} />
                                ))}
                            </datalist>
                            {orderedTrades.map((tradeLabel) => {
                                const rowsInGroup = groupsMap.get(tradeLabel) || [];
                                if (rowsInGroup.length === 0 && tradeLabel === UNGROUPED_LABEL) return null;
                                return (
                                    <div key={tradeLabel} className="sub-materials-trade-group">
                                        <div className="sub-materials-trade-header-row">
                                            <h4 className="sub-materials-trade-header">{tradeLabel}</h4>
                                            <button
                                                type="button"
                                                className="sub-materials-add-item-btn no-print"
                                                onClick={() => addCustomMaterialItem(tradeLabel === UNGROUPED_LABEL ? "" : tradeLabel)}
                                                title={language === "en" ? "Add a material to this category" : "Ajouter un matériau à cette catégorie"}
                                            >
                                                + {language === "en" ? "Add material" : "Ajouter un matériau"}
                                            </button>
                                            {tradeLabel !== UNGROUPED_LABEL && (
                                                <button
                                                    type="button"
                                                    className="sub-materials-remove-trade-btn no-print"
                                                    onClick={() => {
                                                        const msg = language === "en"
                                                            ? `Remove category "${tradeLabel}"? Materials in this category will move to "Other materials".`
                                                            : `Supprimer la catégorie « ${tradeLabel} » ? Les matériaux dedans iront dans « Autres matériaux ».`;
                                                        if (window.confirm(msg)) removeMaterialTrade(tradeLabel);
                                                    }}
                                                    title={language === "en" ? "Remove this category" : "Supprimer cette catégorie"}
                                                    aria-label={language === "en" ? "Remove category" : "Supprimer la catégorie"}
                                                >×</button>
                                            )}
                                        </div>
                                        <div className="sub-materials-grid">
                                            {rowsInGroup.map((row) => (
                                                <div key={row.id} className="sub-material-card">
                                                    <button
                                                        type="button"
                                                        className="sub-material-remove-btn no-print"
                                                        onClick={() => removeMaterialRow(row.id)}
                                                        title={language === "en" ? "Remove this item" : "Retirer cet item"}
                                                        aria-label={language === "en" ? "Remove" : "Retirer"}
                                                    >×</button>
                                                    <div className="sub-material-thumb">
                                                        {row.imageUrl
                                                            ? <img src={row.imageUrl} alt={row.category} className="sub-material-img" />
                                                            : <div className="sub-material-img-placeholder">▪</div>
                                                        }
                                                        <label className="sub-material-photo-btn no-print" title={language === "en" ? "Add or change photo" : "Ajouter ou changer la photo"}>
                                                            <span aria-hidden="true">📷</span>
                                                            <input
                                                                type="file"
                                                                accept="image/*"
                                                                style={{ display: "none" }}
                                                                onChange={(e) => {
                                                                    const file = e.target.files && e.target.files[0];
                                                                    if (file) setMaterialPhotoFromFile(row.id, file, !!row.isCustom);
                                                                    e.target.value = "";
                                                                }}
                                                            />
                                                        </label>
                                                        {row.imageUrl && (
                                                            <button
                                                                type="button"
                                                                className="sub-material-photo-clear no-print"
                                                                onClick={() => clearMaterialPhoto(row.id, !!row.isCustom)}
                                                                title={language === "en" ? "Remove photo" : "Retirer la photo"}
                                                                aria-label={language === "en" ? "Remove photo" : "Retirer la photo"}
                                                            >×</button>
                                                        )}
                                                    </div>
                                                    <div className="sub-material-info">
                                                        <div className="sub-material-card-head">
                                                            {row.isCustom ? (
                                                                <input
                                                                    className="sub-material-edit-input sub-material-edit-input--cat"
                                                                    type="text"
                                                                    value={row.category}
                                                                    placeholder={language === "en" ? "Category" : "Catégorie"}
                                                                    onChange={(e) => updateCustomMaterialItem(row.id, "category", e.target.value)}
                                                                />
                                                            ) : (
                                                                <p className="sub-material-category">{row.category}</p>
                                                            )}
                                                            <span className="sub-material-print-checkbox print-only" aria-hidden="true"></span>
                                                        </div>
                                                        {row.isCustom ? (
                                                            <>
                                                                <input
                                                                    className="sub-material-edit-input"
                                                                    type="text"
                                                                    value={row.description}
                                                                    placeholder={language === "en" ? "Description" : "Description"}
                                                                    onChange={(e) => updateCustomMaterialItem(row.id, "description", e.target.value)}
                                                                />
                                                                <input
                                                                    className="sub-material-edit-input sub-material-edit-input--price"
                                                                    type="number"
                                                                    min="0"
                                                                    step="0.01"
                                                                    value={row.price || ""}
                                                                    placeholder={language === "en" ? "Price" : "Prix"}
                                                                    onChange={(e) => updateCustomMaterialItem(row.id, "price", e.target.value)}
                                                                />
                                                                <input
                                                                    className="sub-material-edit-input"
                                                                    type="url"
                                                                    value={row.merchantUrl}
                                                                    placeholder={language === "en" ? "Merchant URL (optional)" : "URL marchand (optionnel)"}
                                                                    onChange={(e) => updateCustomMaterialItem(row.id, "merchantUrl", e.target.value)}
                                                                />
                                                            </>
                                                        ) : (
                                                            <>
                                                                {row.description && <p className="sub-material-desc">{row.description}</p>}
                                                                {row.price > 0 && <p className="sub-material-price">{formatCAD(row.price)}</p>}
                                                                {row.merchantUrl && (
                                                                    <a className="sub-material-url" href={row.merchantUrl}
                                                                        target="_blank" rel="noopener noreferrer">
                                                                        {(() => { try { return new URL(row.merchantUrl).hostname.replace("www.", ""); } catch (_e) { return row.merchantUrl.slice(0, 30); } })()}
                                                                    </a>
                                                                )}
                                                            </>
                                                        )}
                                                        <input
                                                            className="sub-material-trade-input no-print"
                                                            type="text"
                                                            list={tradeListId}
                                                            value={materialTradeAssignments[row.id] || ""}
                                                            placeholder={language === "en" ? "Category (e.g. Plumbing)" : "Catégorie (ex. Plomberie)"}
                                                            onChange={(e) => setMaterialTradeFor(row.id, e.target.value)}
                                                        />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    );
                })()}

                {/* Échéancier et durée */}
                <div className="sub-doc-schedule-section">
                    <p className="sub-doc-section-label">{tx("Échéancier et durée des travaux")}</p>
                    <div className="sub-doc-schedule-grid">
                        <div className="sub-doc-schedule-duration">
                            <label className="sub-doc-schedule-sublabel">{tx("Durée estimée")}</label>
                            <input
                                className="sub-doc-input sub-doc-input--duration"
                                type="text"
                                value={workDuration}
                                onChange={(e) => setWorkDuration(e.target.value)}
                                placeholder={tx("Ex : 3 semaines, 10 jours ouvrables")}
                            />
                        </div>
                        <div className="sub-doc-schedule-detail">
                            <label className="sub-doc-schedule-sublabel">{tx("Étapes / calendrier")}</label>
                            <RichTextArea
                                className="sub-doc-work-rich sub-doc-work-rich--sm"
                                value={workSchedule}
                                onChange={setWorkSchedule}
                                placeholder={tx("Sem. 1 : démolition et préparation\nSem. 2 : installation\nSem. 3 : finition et nettoyage")}
                                minHeight={110}
                            />
                        </div>
                    </div>
                    {/* ── Visual Gantt timeline (#7) ── */}
                    {showTimeline && timelineComputed.totalDays > 0 && (
                        <div className="sub-gantt-section">
                            <div className="sub-gantt-header">
                                <span className="sub-gantt-title">
                                    {language === "en" ? "Visual schedule" : "Échéancier visuel"}
                                </span>
                                <span className="sub-gantt-total">
                                    {timelineComputed.totalDays} {language === "en" ? (timelineComputed.totalDays > 1 ? "working days" : "working day") : (timelineComputed.totalDays > 1 ? "jours ouvrables" : "jour ouvrable")}
                                </span>
                            </div>
                            <div className="sub-gantt-rows">
                                {timelineComputed.phases.map((p) => (
                                    <div key={p.idx} className="sub-gantt-row">
                                        <div className="sub-gantt-row-label">{p.label || `Phase ${p.idx + 1}`}</div>
                                        <div className="sub-gantt-row-track">
                                            <div
                                                className="sub-gantt-row-bar"
                                                style={{
                                                    left: `${p.startPct}%`,
                                                    width: `${p.widthPct}%`,
                                                    background: `linear-gradient(90deg, ${primaryColor}, ${lightenHex(primaryColor, 25)})`
                                                }}
                                            >
                                                <span className="sub-gantt-row-days">{p.days}{language === "en" ? "d" : "j"}</span>
                                            </div>
                                        </div>
                                        <div className="sub-gantt-row-range">
                                            {language === "en" ? "D" : "J"}{p.startDay}–{language === "en" ? "D" : "J"}{p.endDay}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Notes */}
                <div className="sub-doc-notes">
                    <p className="sub-doc-notes-label">{tx("Notes et conditions")}</p>
                    <RichTextArea
                        className="sub-doc-notes-rich"
                        value={notes}
                        onChange={setNotes}
                        placeholder={tx("Conditions de paiement, garanties, exclusions, etc.")}
                        minHeight={120}
                    />
                </div>

                {/* ── Payment plan (#14) — milestone table with $ amounts derived from grand total ── */}
                {showPaymentSchedule && Array.isArray(paymentTerms) && paymentTerms.length > 0 && grandTotal > 0 && (() => {
                    const totalPct = paymentTerms.reduce((s, t) => s + (Number(t.pct) || 0), 0);
                    const isOff = Math.abs(totalPct - 100) > 0.01;
                    return (
                        <div className="sub-payment-section">
                            <p className="sub-doc-notes-label">
                                {language === "en" ? "Payment plan" : "Plan de paiement"}
                            </p>
                            <table className="sub-payment-table">
                                <thead>
                                    <tr>
                                        <th>{language === "en" ? "Milestone" : "Étape"}</th>
                                        <th className="sub-payment-th--num">%</th>
                                        <th className="sub-payment-th--num">{language === "en" ? "Amount (incl. tax)" : "Montant (taxes incl.)"}</th>
                                        <th className="sub-payment-th--action no-print" aria-label="actions"></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {paymentTerms.map((t, i) => {
                                        const pctN = Number(t.pct) || 0;
                                        const amount = Math.round(grandTotal * pctN / 100);
                                        return (
                                            <tr key={i}>
                                                <td>
                                                    <input
                                                        className="sub-payment-input sub-payment-input--label no-print"
                                                        type="text"
                                                        value={t.label || ""}
                                                        placeholder={language === "en" ? `Milestone ${i + 1}` : `Étape ${i + 1}`}
                                                        onChange={(e) => {
                                                            const next = [...paymentTerms];
                                                            next[i] = { ...next[i], label: e.target.value };
                                                            setPaymentTerms(next);
                                                        }}
                                                    />
                                                    <span className="sub-payment-print-label print-only">{t.label || `${language === "en" ? "Milestone" : "Étape"} ${i + 1}`}</span>
                                                </td>
                                                <td className="sub-payment-cell--num">
                                                    <input
                                                        className="sub-payment-input sub-payment-input--pct no-print"
                                                        type="number"
                                                        min="0"
                                                        max="100"
                                                        step="0.5"
                                                        value={t.pct ?? ""}
                                                        onChange={(e) => {
                                                            const next = [...paymentTerms];
                                                            next[i] = { ...next[i], pct: e.target.value };
                                                            setPaymentTerms(next);
                                                        }}
                                                    />
                                                    <span className="sub-payment-print-pct print-only">{pctN}%</span>
                                                </td>
                                                <td className="sub-payment-cell--num">{formatCAD(amount)}</td>
                                                <td className="sub-payment-cell--action no-print">
                                                    <button
                                                        type="button"
                                                        className="sub-payment-row-remove"
                                                        onClick={() => setPaymentTerms(paymentTerms.filter((_, j) => j !== i))}
                                                        title={language === "en" ? "Remove this milestone" : "Supprimer cette étape"}
                                                        aria-label="Remove"
                                                    >×</button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    <tr className="sub-payment-total-row">
                                        <td><strong>{language === "en" ? "Total" : "Total"}</strong></td>
                                        <td className="sub-payment-cell--num"><strong>{totalPct}%</strong></td>
                                        <td className="sub-payment-cell--num"><strong>{formatCAD(grandTotal)}</strong></td>
                                        <td className="sub-payment-cell--action no-print"></td>
                                    </tr>
                                </tbody>
                            </table>
                            <div className="sub-payment-actions no-print">
                                <button
                                    type="button"
                                    className="sub-payment-add-btn"
                                    onClick={() => setPaymentTerms([...paymentTerms, { label: "", pct: "" }])}
                                >+ {language === "en" ? "Add milestone" : "Ajouter une étape"}</button>
                                {paymentTerms.length > 0 && totalPct > 0 && (
                                    <button
                                        type="button"
                                        className="sub-payment-add-btn sub-payment-normalize-btn"
                                        onClick={() => {
                                            // Rescale every line so the total = exactly 100%
                                            if (totalPct === 0) return;
                                            const next = paymentTerms.map((t) => ({
                                                ...t,
                                                pct: Math.round((Number(t.pct) || 0) * 100 / totalPct * 100) / 100
                                            }));
                                            setPaymentTerms(next);
                                        }}
                                        title={language === "en" ? "Rescale all percentages so the total equals exactly 100%" : "Recalculer tous les pourcentages pour totaliser exactement 100%"}
                                    >⚖ {language === "en" ? "Rescale to 100%" : "Recalculer à 100%"}</button>
                                )}
                                {isOff && (
                                    <span className="sub-payment-warning">
                                        {language === "en"
                                            ? `⚠ Total is ${totalPct}% — adjust to 100%.`
                                            : `⚠ Le total est de ${totalPct}% — ajuste à 100%.`}
                                    </span>
                                )}
                            </div>
                        </div>
                    );
                })()}

                {/* Legal clauses */}
                <div className="sub-doc-clauses">
                    <div className="sub-clause-block">
                        <p className="sub-clause-title">Clause de contingence – Conditions imprévues</p>
                        <p className="sub-clause-heading">IMPORTANT — Travaux cachés et conditions imprévues</p>
                        <p className="sub-clause-body">
                            Les prix indiqués dans la présente soumission sont basés sur les conditions visibles au moment de l'estimation.
                        </p>
                        <p className="sub-clause-body">
                            <strong>Advenant la découverte de vices cachés, détériorations, non-conformités ou toute condition imprévue lors de l'ouverture des murs, du retrait du plancher, du plafond ou de tout autre élément de structure</strong>, des travaux supplémentaires pourraient être nécessaires afin d'assurer la sécurité, la conformité et la durabilité du projet.
                        </p>
                        <p className="sub-clause-body">Ces interventions additionnelles feront l'objet :</p>
                        <ul className="sub-clause-list">
                            <li>d'une <strong>communication immédiate au client</strong>,</li>
                            <li>d'une <strong>description claire des correctifs requis</strong>,</li>
                            <li>et d'une <strong>approbation écrite</strong> avant l'exécution.</li>
                        </ul>
                        <p className="sub-clause-body">Aucun travail supplémentaire ne sera effectué sans l'accord préalable du client.</p>
                    </div>

                    <div className="sub-clause-block">
                        <p className="sub-clause-title">Clause – Variation des prix des matériaux</p>
                        <p className="sub-clause-heading">Prix des matériaux et disponibilité</p>
                        <p className="sub-clause-body">
                            Les prix des matériaux indiqués dans la présente soumission sont basés sur les tarifs en vigueur au moment de l'estimation.
                        </p>
                        <p className="sub-clause-body">
                            <strong>Étant donné les fluctuations du marché, la disponibilité des produits, les délais d'approvisionnement et les variations imposées par les fournisseurs</strong>, les coûts des matériaux peuvent être sujets à changement sans préavis.
                        </p>
                        <p className="sub-clause-body">
                            En cas d'augmentation ou de modification significative du prix ou de la disponibilité d'un matériau, une <strong>mise à jour de la soumission sera fournie au client</strong> avant l'achat ou l'exécution des travaux.
                        </p>
                        <p className="sub-clause-body">Aucun ajustement ne sera appliqué sans <strong>approbation préalable du client</strong>.</p>
                    </div>
                </div>

                {/* Footer */}
                <div className="sub-doc-footer">
                    <div className="sub-doc-footer-signature">
                        <div className="sub-signature-line"></div>
                        <p>{tx("Signature du contracteur")}</p>
                    </div>
                    <div className="sub-doc-footer-signature">
                        <div className="sub-signature-line"></div>
                        <p>{tx("Signature du client / Acceptation")}</p>
                    </div>
                </div>

                {!activeEstimate && (
                    <div className="sub-doc-empty-hint no-print">
                        <span className="sub-doc-empty-icon" aria-hidden="true">✦</span>
                        <p>{tx("Génère ou charge un estimé dans l'onglet Dossier pour pré-remplir les lignes automatiquement.")}</p>
                    </div>
                )}
            </div>{/* sub-doc-inner */}
            </div>{/* submission-document */}
            {showLibrary && (
                <MaterialLibraryModal
                    userId={libraryUserId}
                    language={language}
                    onClose={() => setShowLibrary(false)}
                    onPick={(item) => { handlePickFromLibrary(item); setShowLibrary(false); }}
                />
            )}
            {showRecoverPanel && (
                <div className="sub-recover-modal-backdrop" onClick={() => setShowRecoverPanel(false)}>
                    <div className="sub-recover-modal no-print" onClick={(e) => e.stopPropagation()}>
                        <div className="sub-recover-modal-header">
                            <h3>{language === "en" ? "Recover a saved draft" : "Récupérer un brouillon"}</h3>
                            <button type="button" className="sub-recover-close-btn" onClick={() => setShowRecoverPanel(false)} aria-label="Close">×</button>
                        </div>
                        <p className="sub-recover-modal-hint">
                            {language === "en"
                                ? "Drafts auto-saved in your browser. Click one to restore it into the current project (the page will reload)."
                                : "Brouillons sauvegardés automatiquement dans ton navigateur. Clique sur un pour le restaurer dans le projet actif (la page va se recharger)."}
                        </p>
                        {recoverableDrafts.length === 0 ? (
                            <p className="sub-recover-empty">
                                {language === "en"
                                    ? "No saved drafts found in this browser."
                                    : "Aucun brouillon sauvegardé trouvé dans ce navigateur."}
                            </p>
                        ) : (
                            <ul className="sub-recover-list">
                                {recoverableDrafts.map((d) => (
                                    <li key={d.key} className="sub-recover-item">
                                        <button type="button" className="sub-recover-item-btn" onClick={() => restoreDraft(d.key)}>
                                            <div className="sub-recover-item-title">
                                                <strong>{d.projectName}</strong>
                                                {d.room ? <span className="sub-recover-item-room"> · {d.room}</span> : null}
                                            </div>
                                            <div className="sub-recover-item-meta">
                                                {d.clientName ? <span>{d.clientName}</span> : null}
                                                {d.dateIssued ? <span>{d.dateIssued}</span> : null}
                                                {d.quoteNumber ? <span>n° {d.quoteNumber}</span> : null}
                                            </div>
                                            <div className="sub-recover-item-stats">
                                                <span>{d.labor} {language === "en" ? "labor" : "main d'œuvre"}</span>
                                                <span>{d.material} {language === "en" ? "materials" : "matériaux"}</span>
                                                <span>{d.misc} {language === "en" ? "misc" : "divers"}</span>
                                                <span className="sub-recover-item-size">{d.sizeKb} ko</span>
                                            </div>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            )}
        </section>
    );
}

export default memo(SubmissionSection);
