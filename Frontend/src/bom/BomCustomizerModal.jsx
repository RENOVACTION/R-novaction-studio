/* Modal de personnalisation du métré (BOM) avant export PDF.
 *
 * Affiche TOUTES les lignes calculées du BOM, groupées par catégorie, avec
 * pour chacune :
 *   - case « Inclure » (décochée = retiré du PDF)
 *   - dropdown de variantes (si bomVariants définit des alternatives) +
 *     champ texte libre pour saisir un nom personnalisé
 *   - champ numérique pour ajuster la quantité (à commander)
 *
 * Les modifications sont stockées sous `plan.bomItemOverrides` (voir
 * plannerModel.normalizeBomItemOverrides). La clé d'override est figée sur
 * l'item ORIGINAL (cat::name::unit), donc même si l'utilisateur renomme la
 * ligne 100 fois, l'override reste lié à la bonne source.
 */

import React, { useMemo, useState } from "react";
import { computeBom } from "./bomEngine.js";
import { getVariantsForItem } from "./bomVariants.js";
import { BOM_CATEGORIES } from "./bomKits.js";

const MODAL_BACKDROP = {
    position: "fixed",
    inset: 0,
    background: "rgba(8, 12, 20, 0.78)",
    backdropFilter: "blur(4px)",
    zIndex: 1100,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "24px"
};

const MODAL_PANEL = {
    width: "min(1100px, 100%)",
    maxHeight: "92vh",
    display: "flex",
    flexDirection: "column",
    background: "#0f1623",
    border: "1px solid rgba(148, 163, 184, 0.18)",
    borderRadius: "14px",
    boxShadow: "0 24px 60px rgba(0,0,0,0.55)",
    color: "#e2e8f0",
    overflow: "hidden"
};

const HEADER = {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "16px 22px",
    borderBottom: "1px solid rgba(148,163,184,0.14)",
    background: "linear-gradient(180deg, rgba(56,189,248,0.08), transparent)"
};

const TABLE_WRAP = { overflow: "auto", padding: "10px 18px 18px" };
const SECTION = { marginTop: "18px" };
const SECTION_TITLE = {
    fontSize: "0.78rem",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    color: "#7dd3fc",
    margin: "6px 0 8px",
    paddingBottom: "4px",
    borderBottom: "1px solid rgba(125,211,252,0.18)"
};
const ROW = {
    display: "grid",
    gridTemplateColumns: "32px minmax(280px, 2fr) 110px 90px 120px",
    gap: "8px",
    alignItems: "center",
    padding: "6px 4px",
    borderBottom: "1px dashed rgba(148,163,184,0.08)",
    fontSize: "0.82rem"
};
const ROW_HEAD = {
    ...ROW,
    fontWeight: 600,
    fontSize: "0.7rem",
    textTransform: "uppercase",
    letterSpacing: "0.06em",
    color: "#94a3b8",
    borderBottom: "1px solid rgba(148,163,184,0.18)",
    padding: "4px 4px"
};
const CUSTOM_ROW = {
    display: "grid",
    gridTemplateColumns: "minmax(140px, 1fr) minmax(220px, 2fr) 100px 80px 80px",
    gap: "8px",
    alignItems: "center",
    padding: "6px 4px",
    borderBottom: "1px dashed rgba(148,163,184,0.08)",
    fontSize: "0.82rem"
};
const CUSTOM_ROW_HEAD = {
    ...CUSTOM_ROW,
    fontWeight: 600,
    fontSize: "0.7rem",
    textTransform: "uppercase",
    letterSpacing: "0.06em",
    color: "#94a3b8",
    borderBottom: "1px solid rgba(148,163,184,0.18)",
    padding: "4px 4px"
};
const INPUT = {
    width: "100%",
    background: "#0a111c",
    border: "1px solid rgba(148,163,184,0.22)",
    color: "#e2e8f0",
    padding: "5px 7px",
    borderRadius: "5px",
    fontSize: "0.82rem"
};
const FOOTER = {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    padding: "12px 22px",
    borderTop: "1px solid rgba(148,163,184,0.14)",
    background: "rgba(15,22,34,0.96)"
};
const BTN = {
    padding: "8px 14px",
    borderRadius: "8px",
    border: "1px solid rgba(148,163,184,0.22)",
    background: "rgba(255,255,255,0.04)",
    color: "#e2e8f0",
    fontSize: "0.83rem",
    cursor: "pointer",
    fontWeight: 600
};
const BTN_PRIMARY = {
    ...BTN,
    background: "linear-gradient(180deg, #38bdf8, #0284c7)",
    border: "1px solid rgba(56,189,248,0.6)",
    color: "#03131f"
};
const BTN_DANGER = {
    ...BTN,
    color: "#fca5a5",
    border: "1px solid rgba(248,113,113,0.3)"
};

const CUSTOM_VARIANT_VALUE = "__custom__";

export default function BomCustomizerModal({
    isOpen,
    onClose,
    onSave,
    plan,
    faces,
    roomEntries,
    language = "fr",
    initialOverrides = {},
    initialCustomItems = []
}) {
    const isEnglish = language === "en";
    const [overrides, setOverrides] = useState(() => deepCopyOverrides(initialOverrides));
    const [customItems, setCustomItems] = useState(() => deepCopyCustomItems(initialCustomItems));
    const [newDraft, setNewDraft] = useState({ category: BOM_CATEGORIES[0], name: "", unit: "u", quantity: 1 });
    /* Per-category in-progress drafts so each section has its own
     * independent "add a line" form. Indexed by category name. */
    const [categoryDrafts, setCategoryDrafts] = useState({});

    /* Recompute the BOM WITHOUT overrides/custom items applied so the table
     * always shows the original computed items as anchors. */
    const bom = useMemo(() => {
        if (!isOpen) return null;
        try {
            const planNoOv = { ...plan, bomItemOverrides: {}, bomCustomItems: [] };
            return computeBom({ plan: planNoOv, faces, roomEntries, language });
        } catch (err) {
            console.warn("[BomCustomizerModal] computeBom failed", err);
            return null;
        }
    }, [isOpen, plan, faces, roomEntries, language]);

    if (!isOpen) return null;

    const handleUpdate = (key, patch) => {
        setOverrides((prev) => {
            const next = { ...prev };
            const current = { ...(prev[key] || {}) };
            Object.keys(patch).forEach((k) => {
                if (patch[k] === undefined) delete current[k];
                else current[k] = patch[k];
            });
            if (Object.keys(current).length === 0) delete next[key];
            else next[key] = current;
            return next;
        });
    };

    const addCustomItem = () => {
        const name = (newDraft.name || "").trim();
        const qty = Number(newDraft.quantity);
        if (!name || !Number.isFinite(qty) || qty <= 0) return;
        setCustomItems((prev) => ([
            ...prev,
            {
                id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                category: newDraft.category || "Divers",
                name,
                unit: (newDraft.unit || "u").trim() || "u",
                quantity: Math.round(qty * 100) / 100
            }
        ]));
        setNewDraft({ category: newDraft.category, name: "", unit: "u", quantity: 1 });
    };

    const updateCustomItem = (id, patch) => {
        setCustomItems((prev) => prev.map((ci) => (ci.id === id ? { ...ci, ...patch } : ci)));
    };

    const removeCustomItem = (id) => {
        setCustomItems((prev) => prev.filter((ci) => ci.id !== id));
    };

    const updateCategoryDraft = (category, patch) => {
        setCategoryDrafts((prev) => ({
            ...prev,
            [category]: { name: "", quantity: 1, unit: "u", ...(prev[category] || {}), ...patch }
        }));
    };

    const addCustomItemForCategory = (category) => {
        const draft = categoryDrafts[category] || { name: "", quantity: 1, unit: "u" };
        const name = (draft.name || "").trim();
        const qty = Number(draft.quantity);
        if (!name || !Number.isFinite(qty) || qty <= 0) return;
        setCustomItems((prev) => ([
            ...prev,
            {
                id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                category,
                name,
                unit: (draft.unit || "u").trim() || "u",
                quantity: Math.round(qty * 100) / 100
            }
        ]));
        setCategoryDrafts((prev) => ({
            ...prev,
            [category]: { name: "", quantity: 1, unit: "u" }
        }));
    };

    const resetAll = () => { setOverrides({}); setCustomItems([]); setCategoryDrafts({}); };
    const save = () => {
        if (typeof onSave === "function") onSave({ overrides, customItems });
        if (typeof onClose === "function") onClose();
    };

    const totalLines = bom?.materials?.length || 0;
    const overrideCount = Object.keys(overrides).length + customItems.length;

    return (
        <div style={MODAL_BACKDROP} onClick={onClose}>
            <div style={MODAL_PANEL} onClick={(e) => e.stopPropagation()}>
                <header style={HEADER}>
                    <div>
                        <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>
                            {isEnglish ? "Customize materials before PDF" : "Personnaliser les matériaux avant PDF"}
                        </h2>
                        <p style={{ margin: "4px 0 0", fontSize: "0.78rem", color: "#94a3b8" }}>
                            {isEnglish
                                ? `${totalLines} lines computed · ${overrideCount} customized`
                                : `${totalLines} lignes calculées · ${overrideCount} personnalisée${overrideCount > 1 ? "s" : ""}`}
                        </p>
                    </div>
                    <button type="button" style={BTN} onClick={onClose} aria-label="Close">✕</button>
                </header>

                <div style={TABLE_WRAP}>
                    {!bom ? (
                        <p style={{ color: "#94a3b8", padding: "30px", textAlign: "center" }}>
                            {isEnglish
                                ? "No materials to customize yet. Add walls/rooms/symbols first."
                                : "Aucun matériau à personnaliser pour l'instant. Ajoute murs/pièces/symboles d'abord."}
                        </p>
                    ) : (() => {
                        const computedByCat = new Map(bom.byCategory.map((c) => [c.category, c.items]));
                        const customByCat = new Map();
                        customItems.forEach((ci) => {
                            if (!customByCat.has(ci.category)) customByCat.set(ci.category, []);
                            customByCat.get(ci.category).push(ci);
                        });
                        /* Show every BOM category in canonical order so the user can
                         * always add a line — even in an empty category. */
                        const categoriesToRender = BOM_CATEGORIES.slice();
                        // Also surface any non-canonical categories that have computed items.
                        bom.byCategory.forEach(({ category }) => {
                            if (!categoriesToRender.includes(category)) categoriesToRender.push(category);
                        });
                        return categoriesToRender.map((category) => {
                            const items = computedByCat.get(category) || [];
                            const catCustom = customByCat.get(category) || [];
                            const draft = categoryDrafts[category] || { name: "", quantity: 1, unit: "u" };
                            return (
                        <section key={category} style={SECTION}>
                            <h3 style={SECTION_TITLE}>{category}</h3>
                            {items.length > 0 && (
                            <div style={ROW_HEAD}>
                                <span>{isEnglish ? "Use" : "Inclure"}</span>
                                <span>{isEnglish ? "Item (choose variant or type free name)" : "Article (variante ou nom libre)"}</span>
                                <span>{isEnglish ? "Quantity" : "Quantité"}</span>
                                <span>{isEnglish ? "Unit" : "Unité"}</span>
                                <span>{isEnglish ? "Source" : "Source"}</span>
                            </div>
                            )}
                            {items.map((item) => {
                                const key = item.overrideKey || `${item.category}::${item.originalName || item.name}::${item.unit}`;
                                const ov = overrides[key] || {};
                                const include = ov.include !== false;
                                const variants = getVariantsForItem(item.originalName || item.name);
                                const currentName = ov.displayName || item.originalName || item.name;
                                const variantValue = (variants && variants.includes(currentName))
                                    ? currentName
                                    : (ov.displayName ? CUSTOM_VARIANT_VALUE : (item.originalName || item.name));
                                const qtyValue = ov.quantityOverride != null ? ov.quantityOverride : item.orderedQuantity;
                                const unitValue = ov.unitOverride || item.unit;
                                const sourceSummary = summarizeSources(item.sources, isEnglish);

                                return (
                                    <div key={key} style={{ ...ROW, opacity: include ? 1 : 0.45 }}>
                                        <input
                                            type="checkbox"
                                            checked={include}
                                            onChange={(e) => handleUpdate(key, { include: e.target.checked ? undefined : false })}
                                        />
                                        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                                            {variants && variants.length > 0 ? (
                                                <select
                                                    style={INPUT}
                                                    value={variantValue}
                                                    onChange={(e) => {
                                                        const v = e.target.value;
                                                        if (v === CUSTOM_VARIANT_VALUE) {
                                                            handleUpdate(key, { displayName: currentName });
                                                        } else if (v === (item.originalName || item.name)) {
                                                            handleUpdate(key, { displayName: undefined });
                                                        } else {
                                                            handleUpdate(key, { displayName: v });
                                                        }
                                                    }}
                                                >
                                                    {variants.map((v) => (
                                                        <option key={v} value={v}>{v}</option>
                                                    ))}
                                                    <option value={CUSTOM_VARIANT_VALUE}>
                                                        {isEnglish ? "✏️ Custom name…" : "✏️ Nom personnalisé…"}
                                                    </option>
                                                </select>
                                            ) : null}
                                            <input
                                                type="text"
                                                style={{ ...INPUT, fontSize: "0.78rem", opacity: 0.92 }}
                                                value={currentName}
                                                placeholder={item.originalName || item.name}
                                                onChange={(e) => {
                                                    const v = e.target.value;
                                                    if (!v || v === (item.originalName || item.name)) {
                                                        handleUpdate(key, { displayName: undefined });
                                                    } else {
                                                        handleUpdate(key, { displayName: v });
                                                    }
                                                }}
                                            />
                                        </div>
                                        <input
                                            type="number"
                                            min={0}
                                            step={0.1}
                                            style={INPUT}
                                            value={qtyValue}
                                            onChange={(e) => {
                                                const n = Number(e.target.value);
                                                if (!Number.isFinite(n) || n < 0) {
                                                    handleUpdate(key, { quantityOverride: undefined });
                                                } else if (Math.abs(n - item.orderedQuantity) < 0.001) {
                                                    handleUpdate(key, { quantityOverride: undefined });
                                                } else {
                                                    handleUpdate(key, { quantityOverride: n });
                                                }
                                            }}
                                        />
                                        <input
                                            type="text"
                                            style={INPUT}
                                            value={unitValue}
                                            onChange={(e) => {
                                                const v = e.target.value;
                                                if (!v || v === item.unit) {
                                                    handleUpdate(key, { unitOverride: undefined });
                                                } else {
                                                    handleUpdate(key, { unitOverride: v });
                                                }
                                            }}
                                        />
                                        <span title={sourceSummary.full} style={{ fontSize: "0.72rem", color: "#94a3b8" }}>
                                            {sourceSummary.short}
                                        </span>
                                    </div>
                                );
                            })}

                            {/* Custom items added by user, scoped to this category */}
                            {catCustom.map((ci) => (
                                <div key={ci.id} style={{ ...ROW, background: "rgba(56,189,248,0.04)" }}>
                                    <span style={{ color: "#7dd3fc", fontSize: "0.82rem", textAlign: "center" }} title={isEnglish ? "Custom" : "Personnalisé"}>★</span>
                                    <input
                                        type="text"
                                        style={INPUT}
                                        value={ci.name}
                                        placeholder={isEnglish ? "Item name" : "Nom de l'article"}
                                        onChange={(e) => updateCustomItem(ci.id, { name: e.target.value })}
                                    />
                                    <input
                                        type="number"
                                        min={0}
                                        step={0.1}
                                        style={INPUT}
                                        value={ci.quantity}
                                        onChange={(e) => {
                                            const n = Number(e.target.value);
                                            updateCustomItem(ci.id, { quantity: Number.isFinite(n) && n >= 0 ? n : 0 });
                                        }}
                                    />
                                    <input
                                        type="text"
                                        style={INPUT}
                                        value={ci.unit}
                                        onChange={(e) => updateCustomItem(ci.id, { unit: e.target.value })}
                                    />
                                    <button
                                        type="button"
                                        style={{ ...BTN_DANGER, padding: "4px 10px", fontSize: "0.74rem" }}
                                        onClick={() => removeCustomItem(ci.id)}
                                        title={isEnglish ? "Remove" : "Retirer"}
                                    >
                                        ✕ {isEnglish ? "Remove" : "Retirer"}
                                    </button>
                                </div>
                            ))}

                            {/* Per-category add row */}
                            <div style={{ ...ROW, background: "rgba(56,189,248,0.07)", border: "1px dashed rgba(56,189,248,0.35)", borderRadius: 6, marginTop: 6 }}>
                                <span style={{ color: "#7dd3fc", fontWeight: 700, textAlign: "center" }}>+</span>
                                <input
                                    type="text"
                                    style={INPUT}
                                    value={draft.name}
                                    placeholder={isEnglish
                                        ? `New item in "${category}"…`
                                        : `Nouvel article dans « ${category} »…`}
                                    onChange={(e) => updateCategoryDraft(category, { name: e.target.value })}
                                    onKeyDown={(e) => { if (e.key === "Enter") addCustomItemForCategory(category); }}
                                />
                                <input
                                    type="number"
                                    min={0}
                                    step={0.1}
                                    style={INPUT}
                                    value={draft.quantity}
                                    onChange={(e) => updateCategoryDraft(category, { quantity: Number(e.target.value) })}
                                />
                                <input
                                    type="text"
                                    style={INPUT}
                                    value={draft.unit}
                                    onChange={(e) => updateCategoryDraft(category, { unit: e.target.value })}
                                    placeholder="u"
                                />
                                <button
                                    type="button"
                                    style={{ ...BTN_PRIMARY, padding: "4px 10px", fontSize: "0.78rem" }}
                                    onClick={() => addCustomItemForCategory(category)}
                                    disabled={!String(draft.name || "").trim() || !(Number(draft.quantity) > 0)}
                                    title={isEnglish ? `Add to ${category}` : `Ajouter dans ${category}`}
                                >
                                    {isEnglish ? "Add" : "Ajouter"}
                                </button>
                            </div>
                        </section>
                            );
                        });
                    })()}
                </div>

                <footer style={FOOTER}>
                    <button type="button" style={BTN_DANGER} onClick={resetAll}>
                        {isEnglish ? "Reset all to defaults" : "Tout réinitialiser"}
                    </button>
                    <div style={{ display: "flex", gap: "10px" }}>
                        <button type="button" style={BTN} onClick={onClose}>
                            {isEnglish ? "Cancel" : "Annuler"}
                        </button>
                        <button type="button" style={BTN_PRIMARY} onClick={save}>
                            {isEnglish ? "Apply & close" : "Appliquer & fermer"}
                        </button>
                    </div>
                </footer>
            </div>
        </div>
    );
}

function deepCopyOverrides(raw) {
    const out = {};
    Object.keys(raw || {}).forEach((k) => { out[k] = { ...raw[k] }; });
    return out;
}

function deepCopyCustomItems(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.map((ci) => ({ ...ci }));
}

function summarizeSources(sources, isEnglish) {
    if (!Array.isArray(sources) || sources.length === 0) {
        return { short: isEnglish ? "—" : "—", full: "" };
    }
    const rooms = Array.from(new Set(sources.map((s) => s.room).filter(Boolean))).sort((a, b) => a - b);
    const short = rooms.length === 1
        ? (isEnglish ? `Room ${rooms[0]}` : `Pièce ${rooms[0]}`)
        : (isEnglish ? `${rooms.length} rooms` : `${rooms.length} pièces`);
    const full = sources.map((s) => `${isEnglish ? "Room" : "Pièce"} ${s.room}${s.symbol ? ` · ${s.symbol}` : ""} : ${s.qty}`).join("\n");
    return { short, full };
}
