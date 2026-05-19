/* Panneau Métré (BOM) — visible dans l'inspecteur du planner.
 *
 * Deux modes d'affichage :
 *   1. Inline (compact) — intégré à l'inspecteur, vue rapide.
 *   2. Maximisé (modal plein écran) — bouton 🗖 Agrandir : panneau
 *      beaucoup plus large avec options d'affichage (unités pi²/m²,
 *      tri pièces, regroupement matériaux, toutes catégories ouvertes,
 *      copie CSV) pour aider à déterminer la quantité des matériaux.
 *
 * Affiche la liste des pièces détectées avec :
 *   • numéro de badge
 *   • type de pièce (menu déroulant — ROOM_KIND_OPTIONS)
 *   • surfaces (plancher, plafond, murs intérieurs/extérieurs)
 *   • case à cocher "exclure du métré"
 *
 * Puis un tableau de matériaux regroupés par catégorie, avec quantité,
 * facteur de perte et quantité à commander.
 *
 * Le composant ne fait que du calcul + de l'UI. Les changements (kind /
 * exclusion) remontent via les callbacks `onChangeRoomKind` et
 * `onToggleExcluded` que RoomEditor doit fournir.
 */

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { computeBom, isDiscreteUnit } from "./bomEngine.js";
import { FLOOR_FINISH_OPTIONS, resolveFloorFinish } from "./bomKits.js";

const SQFT_TO_SQM = 0.092903;
const FT_TO_M = 0.3048;

function formatQty(value, unit) {
    if (!Number.isFinite(value)) return "—";
    // Tout ce qui n'est pas une mesure continue (pi², pi, m, L, kg…)
    // doit être arrondi vers le haut : on ne peut pas acheter une
    // fraction de boîte, sac, paquet, kit, etc.
    const discrete = isDiscreteUnit(unit);
    const rounded = discrete ? Math.ceil(value) : Math.round(value * 10) / 10;
    return rounded.toLocaleString("fr-CA");
}

function formatArea(sqft, unitSystem) {
    if (!Number.isFinite(sqft)) return "—";
    if (unitSystem === "metric") {
        const sqm = sqft * SQFT_TO_SQM;
        return `${sqm.toLocaleString("fr-CA", { maximumFractionDigits: 1 })} m²`;
    }
    return `${sqft.toLocaleString("fr-CA", { maximumFractionDigits: 1 })} pi²`;
}

function formatLength(ft, unitSystem) {
    if (!Number.isFinite(ft)) return "—";
    if (unitSystem === "metric") {
        const m = ft * FT_TO_M;
        return `${m.toLocaleString("fr-CA", { maximumFractionDigits: 1 })} m`;
    }
    return `${Math.round(ft).toLocaleString("fr-CA")} pi`;
}

function buildCsv(rooms, byCategory, totals, lang) {
    const rows = [];
    rows.push([
        lang === "en" ? "Section" : "Section",
        lang === "en" ? "Item" : "Élément",
        lang === "en" ? "Value" : "Valeur",
        lang === "en" ? "Unit" : "Unité"
    ]);
    rooms.forEach((r) => {
        const tag = lang === "en" ? `Room ${r.number}` : `Pièce ${r.number}`;
        if (r.excluded) {
            rows.push([tag, lang === "en" ? "Excluded" : "Exclue", "1", ""]);
            return;
        }
        rows.push([tag, lang === "en" ? "Floor" : "Plancher", r.floorSf.toFixed(1), "pi²"]);
        rows.push([tag, lang === "en" ? "Ceiling" : "Plafond", r.ceilingSf.toFixed(1), "pi²"]);
        rows.push([tag, lang === "en" ? "Walls total" : "Murs total", r.wallSfTotal.toFixed(1), "pi²"]);
        rows.push([tag, lang === "en" ? "Walls interior" : "Murs intérieurs", r.wallSfInterior.toFixed(1), "pi²"]);
        rows.push([tag, lang === "en" ? "Walls exterior" : "Murs extérieurs", r.wallSfExterior.toFixed(1), "pi²"]);
        rows.push([tag, lang === "en" ? "Perimeter" : "Périmètre", r.perimeterFt.toFixed(1), "pi"]);
        rows.push([tag, lang === "en" ? "Doors" : "Portes", String(r.doorCount), ""]);
        rows.push([tag, lang === "en" ? "Windows" : "Fenêtres", String(r.windowCount), ""]);
    });
    rows.push([lang === "en" ? "Totals" : "Totaux", lang === "en" ? "Total floor" : "Plancher total", totals.floorSf.toFixed(1), "pi²"]);
    rows.push([lang === "en" ? "Totals" : "Totaux", lang === "en" ? "Total ceiling" : "Plafond total", totals.ceilingSf.toFixed(1), "pi²"]);
    rows.push([lang === "en" ? "Totals" : "Totaux", lang === "en" ? "Total walls" : "Murs total", totals.wallSfTotal.toFixed(1), "pi²"]);
    rows.push([lang === "en" ? "Totals" : "Totaux", lang === "en" ? "Total perimeter" : "Périmètre total", totals.perimeterFt.toFixed(1), "pi"]);
    byCategory.forEach((group) => {
        group.items.forEach((item) => {
            if (item.pack && item.pack.count > 0) {
                const packLabel = lang === "en" ? item.pack.labelEn : item.pack.labelFr;
                rows.push([group.category, item.name, String(item.pack.count), packLabel || ""]);
            } else {
                rows.push([group.category, item.name, String(item.orderedQuantity), item.unit || ""]);
            }
        });
    });
    return rows.map((cols) => cols.map((c) => {
        const s = String(c ?? "");
        if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
        return s;
    }).join(";")).join("\r\n");
}

function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text);
    }
    return new Promise((resolve, reject) => {
        try {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            document.body.removeChild(ta);
            resolve();
        } catch (err) {
            reject(err);
        }
    });
}

function BomPanel({
    plan,
    faces,
    roomEntries,
    language = "fr",
    onChangeRoomKind,
    onToggleExcluded,
    onChangeRoomFloorFinish,
    onToggleBasementSlabRedo
}) {
    const lang = language === "en" ? "en" : "fr";

    // Inline-mode accordion
    const [openCategory, setOpenCategory] = useState(null);

    // Maximized modal + its display options
    const [isMaximized, setIsMaximized] = useState(false);
    const [unitSystem, setUnitSystem] = useState("imperial"); // "imperial" | "metric"
    const [showExcluded, setShowExcluded] = useState(true);
    const [allCategoriesOpen, setAllCategoriesOpen] = useState(true);
    const [groupMode, setGroupMode] = useState("byCategory"); // "byCategory" | "flat"
    const [copyState, setCopyState] = useState("idle"); // "idle" | "copied" | "error"

    const result = useMemo(() => {
        try {
            return computeBom({ plan, faces, roomEntries, language: lang });
        } catch (err) {
            console.warn("[BomPanel] computeBom failed", err);
            return null;
        }
    }, [plan, faces, roomEntries, lang]);

    // ESC closes the modal
    useEffect(() => {
        if (!isMaximized) return undefined;
        const onKey = (e) => { if (e.key === "Escape") setIsMaximized(false); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [isMaximized]);

    if (!result || !Array.isArray(result.rooms) || result.rooms.length === 0) {
        return (
            <div className="planner-inspector-card bom-panel-card">
                <div className="planner-inspector-head">
                    <p className="panel-eyebrow">{lang === "en" ? "Bill of materials" : "Métré"}</p>
                    <strong>{lang === "en" ? "Materials estimate" : "Estimé matériaux"}</strong>
                </div>
                <p className="planner-inspector-note">
                    {lang === "en"
                        ? "Trace at least one closed room to compute materials."
                        : "Trace au moins une pièce fermée pour calculer le métré."}
                </p>
            </div>
        );
    }

    const { rooms, byCategory, totals, roomKindOptions } = result;
    const includedCount = rooms.filter((r) => !r.excluded).length;
    const excludedCount = rooms.length - includedCount;

    const handleSelectAll = () => {
        if (!onToggleExcluded) return;
        rooms.forEach((room) => {
            if (room.excluded) onToggleExcluded(room.number, false);
        });
    };
    const handleDeselectAll = () => {
        if (!onToggleExcluded) return;
        rooms.forEach((room) => {
            if (!room.excluded) onToggleExcluded(room.number, true);
        });
    };

    const handleCopyCsv = async () => {
        try {
            const csv = buildCsv(rooms, byCategory, totals, lang);
            await copyTextToClipboard(csv);
            setCopyState("copied");
            window.setTimeout(() => setCopyState("idle"), 2000);
        } catch (err) {
            console.warn("[BomPanel] CSV copy failed", err);
            setCopyState("error");
            window.setTimeout(() => setCopyState("idle"), 2500);
        }
    };

    // ── Sub-renderers ──────────────────────────────────────────────

    const renderRoomCards = (compact) => (
        <div className="bom-rooms-list" data-bom-compact={compact ? "1" : "0"}>
            {rooms
                .filter((room) => compact || showExcluded || !room.excluded)
                .map((room) => {
                    const kindMeta = roomKindOptions.find((opt) => opt.id === room.kindId);
                    const kindLabel = kindMeta ? (lang === "en" ? kindMeta.labelEn : kindMeta.labelFr) : room.kindId;
                    const ariaTitle = lang === "en" ? "Include in estimate" : "Inclure dans l'estimé";
                    return (
                        <div
                            key={`bom-room-${room.number}`}
                            className={`bom-room-card${room.excluded ? " bom-room-card-excluded" : ""}`}
                        >
                            <label className="bom-room-card-head">
                                <input
                                    type="checkbox"
                                    className="bom-room-include"
                                    checked={!room.excluded}
                                    onChange={(e) => onToggleExcluded && onToggleExcluded(room.number, !e.target.checked)}
                                    title={ariaTitle}
                                />
                                <span className="bom-room-badge">{room.number}</span>
                                <span className="bom-room-title">
                                    {lang === "en" ? `Room ${room.number}` : `Pièce ${room.number}`}
                                    <span className="bom-room-kind-label"> · {kindLabel}</span>
                                </span>
                            </label>

                            <select
                                className="bom-room-kind"
                                value={room.kindId}
                                disabled={room.excluded}
                                onChange={(e) => onChangeRoomKind && onChangeRoomKind(room.number, e.target.value)}
                            >
                                {roomKindOptions.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                        {lang === "en" ? opt.labelEn : opt.labelFr}
                                    </option>
                                ))}
                            </select>

                            <select
                                className="bom-room-kind bom-room-floor-finish"
                                value={room.floorFinish || "auto"}
                                disabled={room.excluded}
                                title={lang === "en" ? "Floor finish" : "Fini de plancher"}
                                onChange={(e) => onChangeRoomFloorFinish && onChangeRoomFloorFinish(room.number, e.target.value)}
                            >
                                {FLOOR_FINISH_OPTIONS.map((opt) => {
                                    const isAuto = opt.id === "auto";
                                    const resolved = resolveFloorFinish(room);
                                    const resolvedMeta = FLOOR_FINISH_OPTIONS.find((o) => o.id === resolved);
                                    const resolvedLabel = resolvedMeta
                                        ? (lang === "en" ? resolvedMeta.labelEn : resolvedMeta.labelFr)
                                        : resolved;
                                    const baseLabel = lang === "en" ? opt.labelEn : opt.labelFr;
                                    const label = isAuto && resolvedLabel
                                        ? `${baseLabel} → ${resolvedLabel}`
                                        : baseLabel;
                                    return (
                                        <option key={opt.id} value={opt.id}>{label}</option>
                                    );
                                })}
                            </select>

                            {room.kindId === "basement" ? (
                                <label
                                    className="bom-room-slab-redo"
                                    title={lang === "en"
                                        ? "Demolish the existing concrete slab and pour a new one with R10 sub-slab insulation and welded wire mesh before the subfloor."
                                        : "Démolir la dalle de béton existante et en couler une neuve avec isolation R10 sous dalle et treillis métallique avant la pose du sous-plancher."}
                                >
                                    <input
                                        type="checkbox"
                                        checked={!!room.basementSlabRedo}
                                        disabled={room.excluded}
                                        onChange={(e) => onToggleBasementSlabRedo && onToggleBasementSlabRedo(room.number, e.target.checked)}
                                    />
                                    <span>{lang === "en"
                                        ? "Demo + rebuild concrete slab (R10 + mesh)"
                                        : "Démo + refaire la dalle béton (R10 + treillis)"}</span>
                                </label>
                            ) : null}

                            <div className="bom-room-metrics">
                                <div className="bom-room-metric-chip">
                                    <span>{lang === "en" ? "Floor" : "Plancher"}</span>
                                    <strong>{formatArea(room.floorSf, unitSystem)}</strong>
                                </div>
                                <div className="bom-room-metric-chip">
                                    <span>{lang === "en" ? "Walls" : "Murs"}</span>
                                    <strong>{formatArea(room.wallSfTotal, unitSystem)}</strong>
                                </div>
                                {!compact && (
                                    <>
                                        <div className="bom-room-metric-chip">
                                            <span>{lang === "en" ? "Ceiling" : "Plafond"}</span>
                                            <strong>{formatArea(room.ceilingSf, unitSystem)}</strong>
                                        </div>
                                        <div className="bom-room-metric-chip">
                                            <span>{lang === "en" ? "Int. walls" : "Murs int."}</span>
                                            <strong>{formatArea(room.wallSfInterior, unitSystem)}</strong>
                                        </div>
                                        <div className="bom-room-metric-chip">
                                            <span>{lang === "en" ? "Ext. walls" : "Murs ext."}</span>
                                            <strong>{formatArea(room.wallSfExterior, unitSystem)}</strong>
                                        </div>
                                        <div className="bom-room-metric-chip">
                                            <span>{lang === "en" ? "Baseboard" : "Plinthes"}</span>
                                            <strong>{formatLength(room.baseboardFt, unitSystem)}</strong>
                                        </div>
                                    </>
                                )}
                                <div className="bom-room-metric-chip">
                                    <span>{lang === "en" ? "Perim." : "Périm."}</span>
                                    <strong>{formatLength(room.perimeterFt, unitSystem)}</strong>
                                </div>
                                <div className="bom-room-metric-chip">
                                    <span>{lang === "en" ? "Open." : "Ouv."}</span>
                                    <strong>{room.doorCount}P · {room.windowCount}F</strong>
                                </div>
                            </div>
                        </div>
                    );
                })}
        </div>
    );

    const renderTotals = (compact) => (
        <div className="bom-totals">
            <div className="bom-total-chip">
                <span>{lang === "en" ? "Total floor" : "Plancher total"}</span>
                <strong>{formatArea(totals.floorSf, unitSystem)}</strong>
            </div>
            <div className="bom-total-chip">
                <span>{lang === "en" ? "Total walls" : "Murs total"}</span>
                <strong>{formatArea(totals.wallSfTotal, unitSystem)}</strong>
            </div>
            <div className="bom-total-chip">
                <span>{lang === "en" ? "Ceiling" : "Plafond"}</span>
                <strong>{formatArea(totals.ceilingSf, unitSystem)}</strong>
            </div>
            {!compact && (
                <>
                    <div className="bom-total-chip">
                        <span>{lang === "en" ? "Int. walls" : "Murs int."}</span>
                        <strong>{formatArea(totals.wallSfInterior, unitSystem)}</strong>
                    </div>
                    <div className="bom-total-chip">
                        <span>{lang === "en" ? "Ext. walls" : "Murs ext."}</span>
                        <strong>{formatArea(totals.wallSfExterior, unitSystem)}</strong>
                    </div>
                    <div className="bom-total-chip">
                        <span>{lang === "en" ? "Perimeter" : "Périmètre"}</span>
                        <strong>{formatLength(totals.perimeterFt, unitSystem)}</strong>
                    </div>
                </>
            )}
            <div className="bom-total-chip">
                <span>{lang === "en" ? "Doors / Windows" : "Portes / Fenêtres"}</span>
                <strong>{totals.doorCount} / {totals.windowCount}</strong>
            </div>
        </div>
    );

    const renderMaterialTable = (items, keyPrefix) => (
        <table className="bom-category-table">
            <thead>
                <tr>
                    <th>{lang === "en" ? "Item" : "Matériau"}</th>
                    <th>{lang === "en" ? "Qty" : "Qté"}</th>
                    <th>{lang === "en" ? "Unit" : "Unité"}</th>
                    <th>{lang === "en" ? "Waste" : "Perte"}</th>
                    <th>{lang === "en" ? "Order" : "À commander"}</th>
                </tr>
            </thead>
            <tbody>
                {items.map((item) => {
                    const packLabel = item.pack && item.pack.count > 0
                        ? (lang === "en" ? item.pack.labelEn : item.pack.labelFr)
                        : null;
                    const orderCell = item.pack && item.pack.count > 0
                        ? (
                            <>
                                <strong>{item.pack.count} {packLabel}{item.pack.count > 1 && lang !== "en" ? "" : ""}</strong>
                                <span className="bom-pack-detail"> ({formatQty(item.orderedQuantity, item.unit)} {item.unit})</span>
                            </>
                        )
                        : <strong>{formatQty(item.orderedQuantity, item.unit)}</strong>;
                    return (
                        <tr key={`${keyPrefix}-${item.name}`}>
                            <td>{item.name}</td>
                            <td>{formatQty(item.quantity, item.unit)}</td>
                            <td>{item.unit}</td>
                            <td>{Math.round(((item.wasteFactor || 1) - 1) * 100)}%</td>
                            <td>{orderCell}</td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );

    const renderModalMaterials = () => {
        if (!byCategory || byCategory.length === 0) {
            return (
                <p className="planner-inspector-note">
                    {lang === "en" ? "Pick a room type to compute materials." : "Choisis un type de pièce pour calculer les matériaux."}
                </p>
            );
        }
        if (groupMode === "flat") {
            const allItems = byCategory.flatMap((g) => g.items.map((it) => ({ ...it, _cat: g.category })));
            allItems.sort((a, b) => a.name.localeCompare(b.name, lang === "en" ? "en" : "fr"));
            return (
                <div className="bom-materials bom-materials-flat">
                    {renderMaterialTable(allItems, "flat")}
                </div>
            );
        }
        return (
            <div className="bom-materials">
                {byCategory.map((group) => {
                    const isOpen = allCategoriesOpen || openCategory === group.category;
                    return (
                        <div key={group.category} className={`bom-category${isOpen ? " bom-category-open" : ""}`}>
                            <button
                                type="button"
                                className="bom-category-head"
                                onClick={() => {
                                    if (allCategoriesOpen) {
                                        setAllCategoriesOpen(false);
                                        setOpenCategory(group.category);
                                    } else {
                                        setOpenCategory(isOpen ? null : group.category);
                                    }
                                }}
                            >
                                <span className="bom-category-name">{group.category}</span>
                                <span className="bom-category-count">{group.items.length}</span>
                            </button>
                            {isOpen && renderMaterialTable(group.items, group.category)}
                        </div>
                    );
                })}
            </div>
        );
    };

    // ── Inline (compact) view ──────────────────────────────────────

    const inlineCard = (
        <div className="planner-inspector-card bom-panel-card">
            <div className="planner-inspector-head bom-panel-head">
                <div className="bom-panel-head-title">
                    <p className="panel-eyebrow">{lang === "en" ? "Bill of materials" : "Métré"}</p>
                    <strong>{lang === "en" ? "Materials estimate" : "Estimé matériaux"}</strong>
                </div>
            </div>

            <button
                type="button"
                className="bom-maximize-banner"
                onClick={() => setIsMaximized(true)}
                title={lang === "en" ? "Open full-screen view" : "Ouvrir en grand"}
            >
                <span className="bom-maximize-banner-icon" aria-hidden="true">🗖</span>
                <span className="bom-maximize-banner-text">
                    <strong>
                        {lang === "en"
                            ? "Open full view"
                            : "Voir tout en grand"}
                    </strong>
                    <small>
                        {lang === "en"
                            ? "All surfaces, all materials, more options"
                            : "Toutes les surfaces, tous les matériaux, plus d'options"}
                    </small>
                </span>
                <span className="bom-maximize-banner-arrow" aria-hidden="true">›</span>
            </button>

            <div className="bom-rooms-toolbar">
                <span className="bom-rooms-count">
                    {lang === "en"
                        ? `${includedCount} included · ${excludedCount} excluded`
                        : `${includedCount} incluses · ${excludedCount} exclues`}
                </span>
                <div className="bom-rooms-toolbar-actions">
                    <button type="button" className="bom-toolbar-btn" onClick={handleSelectAll}>
                        {lang === "en" ? "Select all" : "Tout inclure"}
                    </button>
                    <button type="button" className="bom-toolbar-btn" onClick={handleDeselectAll}>
                        {lang === "en" ? "Deselect all" : "Tout exclure"}
                    </button>
                </div>
            </div>

            {renderRoomCards(true)}
            {renderTotals(true)}
            <div className="bom-materials">
                {byCategory.length === 0 ? (
                    <p className="planner-inspector-note">
                        {lang === "en" ? "Pick a room type to compute materials." : "Choisis un type de pièce pour calculer les matériaux."}
                    </p>
                ) : byCategory.map((group) => {
                    const isOpen = openCategory === group.category;
                    return (
                        <div key={group.category} className={`bom-category${isOpen ? " bom-category-open" : ""}`}>
                            <button
                                type="button"
                                className="bom-category-head"
                                onClick={() => setOpenCategory(isOpen ? null : group.category)}
                            >
                                <span className="bom-category-name">{group.category}</span>
                                <span className="bom-category-count">{group.items.length}</span>
                            </button>
                            {isOpen && renderMaterialTable(group.items, `inline-${group.category}`)}
                        </div>
                    );
                })}
            </div>

            <p className="planner-inspector-note bom-disclaimer">
                {lang === "en"
                    ? "Quantities are estimates — verify with a licensed contractor before purchase."
                    : "Quantités estimées — vérifie avec un entrepreneur licencié avant l'achat."}
            </p>
        </div>
    );

    // ── Maximized modal view ───────────────────────────────────────

    const maximizedModal = isMaximized ? (
        <div
            className="bom-modal-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={lang === "en" ? "Bill of materials — full view" : "Métré — vue agrandie"}
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) setIsMaximized(false);
            }}
        >
            <div className="bom-modal-shell">
                <header className="bom-modal-head">
                    <div className="bom-modal-title">
                        <p className="panel-eyebrow">{lang === "en" ? "Bill of materials" : "Métré"}</p>
                        <strong>{lang === "en" ? "Surfaces & materials" : "Surfaces & matériaux"}</strong>
                    </div>
                    <div className="bom-modal-actions">
                        <div className="bom-modal-segment" role="group" aria-label={lang === "en" ? "Units" : "Unités"}>
                            <button
                                type="button"
                                aria-pressed={unitSystem === "imperial" ? "true" : "false"}
                                className={unitSystem === "imperial" ? "bom-seg-btn is-active" : "bom-seg-btn"}
                                onClick={() => setUnitSystem("imperial")}
                            >pi² / pi</button>
                            <button
                                type="button"
                                aria-pressed={unitSystem === "metric" ? "true" : "false"}
                                className={unitSystem === "metric" ? "bom-seg-btn is-active" : "bom-seg-btn"}
                                onClick={() => setUnitSystem("metric")}
                            >m² / m</button>
                        </div>
                        <div className="bom-modal-segment" role="group" aria-label={lang === "en" ? "Grouping" : "Regroupement"}>
                            <button
                                type="button"
                                aria-pressed={groupMode === "byCategory" ? "true" : "false"}
                                className={groupMode === "byCategory" ? "bom-seg-btn is-active" : "bom-seg-btn"}
                                onClick={() => setGroupMode("byCategory")}
                                title={lang === "en" ? "Group by category" : "Regrouper par catégorie"}
                            >{lang === "en" ? "By category" : "Par catégorie"}</button>
                            <button
                                type="button"
                                aria-pressed={groupMode === "flat" ? "true" : "false"}
                                className={groupMode === "flat" ? "bom-seg-btn is-active" : "bom-seg-btn"}
                                onClick={() => setGroupMode("flat")}
                                title={lang === "en" ? "Flat alphabetical list" : "Liste alphabétique"}
                            >{lang === "en" ? "Flat list" : "Liste à plat"}</button>
                        </div>
                        <label className="bom-modal-check">
                            <input
                                type="checkbox"
                                checked={allCategoriesOpen}
                                onChange={(e) => setAllCategoriesOpen(e.target.checked)}
                            />
                            <span>{lang === "en" ? "Expand all" : "Tout déplier"}</span>
                        </label>
                        <label className="bom-modal-check">
                            <input
                                type="checkbox"
                                checked={showExcluded}
                                onChange={(e) => setShowExcluded(e.target.checked)}
                            />
                            <span>{lang === "en" ? "Show excluded" : "Afficher exclues"}</span>
                        </label>
                        <button
                            type="button"
                            className="bom-modal-btn"
                            onClick={handleCopyCsv}
                            title={lang === "en" ? "Copy data as CSV" : "Copier les données en CSV"}
                        >
                            {copyState === "copied"
                                ? (lang === "en" ? "✓ Copied" : "✓ Copié")
                                : copyState === "error"
                                    ? (lang === "en" ? "Copy failed" : "Échec")
                                    : (lang === "en" ? "📋 Copy CSV" : "📋 Copier CSV")}
                        </button>
                        <button
                            type="button"
                            className="bom-modal-close"
                            onClick={() => setIsMaximized(false)}
                            aria-label={lang === "en" ? "Close" : "Fermer"}
                            title={lang === "en" ? "Close (Esc)" : "Fermer (Échap)"}
                        >×</button>
                    </div>
                </header>

                <div className="bom-modal-body">
                    <section className="bom-modal-section">
                        <div className="bom-modal-section-head">
                            <h3>{lang === "en" ? "Rooms" : "Pièces"}</h3>
                            <div className="bom-rooms-toolbar-actions">
                                <span className="bom-rooms-count">
                                    {lang === "en"
                                        ? `${includedCount} included · ${excludedCount} excluded`
                                        : `${includedCount} incluses · ${excludedCount} exclues`}
                                </span>
                                <button type="button" className="bom-toolbar-btn" onClick={handleSelectAll}>
                                    {lang === "en" ? "Select all" : "Tout inclure"}
                                </button>
                                <button type="button" className="bom-toolbar-btn" onClick={handleDeselectAll}>
                                    {lang === "en" ? "Deselect all" : "Tout exclure"}
                                </button>
                            </div>
                        </div>
                        {renderRoomCards(false)}
                    </section>

                    <section className="bom-modal-section">
                        <div className="bom-modal-section-head">
                            <h3>{lang === "en" ? "Totals" : "Totaux"}</h3>
                        </div>
                        {renderTotals(false)}
                    </section>

                    <section className="bom-modal-section">
                        <div className="bom-modal-section-head">
                            <h3>{lang === "en" ? "Materials" : "Matériaux"}</h3>
                        </div>
                        {renderModalMaterials()}
                    </section>

                    <p className="planner-inspector-note bom-disclaimer">
                        {lang === "en"
                            ? "Quantities are estimates — verify with a licensed contractor before purchase. Use 📄 PDF plan to export these measurements."
                            : "Quantités estimées — vérifie avec un entrepreneur licencié avant l'achat. Utilise 📄 PDF du plan pour exporter ces mesures."}
                    </p>
                </div>
            </div>
        </div>
    ) : null;

    return (
        <>
            {inlineCard}
            {maximizedModal && typeof document !== "undefined"
                ? createPortal(maximizedModal, document.body)
                : null}
        </>
    );
}

export default BomPanel;
