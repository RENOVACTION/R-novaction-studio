/* Panneau Métré (BOM) — visible dans l'inspecteur du planner.
 *
 * Affiche la liste des pièces détectées avec :
 *   • numéro de badge
 *   • type de pièce (menu déroulant — ROOM_KIND_OPTIONS)
 *   • surfaces (plancher, murs)
 *   • case à cocher "exclure du métré"
 *
 * Puis un tableau de matériaux regroupés par catégorie, avec quantité,
 * facteur de perte et quantité à commander.
 *
 * Le composant ne fait que du calcul + de l'UI. Les changements (kind /
 * exclusion) remontent via les callbacks `onChangeRoomKind` et
 * `onToggleExcluded` que RoomEditor doit fournir.
 */

import React, { useMemo, useState } from "react";
import { computeBom } from "./bomEngine.js";

function formatNumber(value, unit) {
    if (!Number.isFinite(value)) return "—";
    const decimals = unit === "u" || unit === "boîte" || unit === "kit" || unit === "rouleau" || unit === "tube" || unit === "sac" ? 0 : 1;
    const rounded = decimals === 0 ? Math.ceil(value) : Math.round(value * 10) / 10;
    return rounded.toLocaleString("fr-CA");
}

function BomPanel({
    plan,
    faces,
    roomEntries,
    language = "fr",
    onChangeRoomKind,
    onToggleExcluded
}) {
    const lang = language === "en" ? "en" : "fr";
    const [openCategory, setOpenCategory] = useState(null);

    const result = useMemo(() => {
        try {
            return computeBom({ plan, faces, roomEntries, language: lang });
        } catch (err) {
            // log silencieux : le panneau reste utilisable
            console.warn("[BomPanel] computeBom failed", err);
            return null;
        }
    }, [plan, faces, roomEntries, lang]);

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

    const { rooms, materials, byCategory, totals, roomKindOptions } = result;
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

    return (
        <div className="planner-inspector-card bom-panel-card">
            <div className="planner-inspector-head">
                <p className="panel-eyebrow">{lang === "en" ? "Bill of materials" : "Métré"}</p>
                <strong>{lang === "en" ? "Materials estimate" : "Estimé matériaux"}</strong>
            </div>

            {/* Rooms toolbar */}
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

            {/* Rooms cards */}
            <div className="bom-rooms-list">
                {rooms.map((room) => {
                    const kindMeta = roomKindOptions.find((opt) => opt.id === room.kindId);
                    const kindLabel = kindMeta ? (lang === "en" ? kindMeta.labelEn : kindMeta.labelFr) : room.kindId;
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
                                    title={lang === "en" ? "Include in estimate" : "Inclure dans l'estimé"}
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

                            <div className="bom-room-metrics">
                                <div className="bom-room-metric-chip">
                                    <span>{lang === "en" ? "Floor" : "Plancher"}</span>
                                    <strong>{room.floorSf.toLocaleString("fr-CA")} pi²</strong>
                                </div>
                                <div className="bom-room-metric-chip">
                                    <span>{lang === "en" ? "Walls" : "Murs"}</span>
                                    <strong>{room.wallSfTotal.toLocaleString("fr-CA")} pi²</strong>
                                </div>
                                <div className="bom-room-metric-chip">
                                    <span>{lang === "en" ? "Perim." : "Périm."}</span>
                                    <strong>{Math.round(room.perimeterFt).toLocaleString("fr-CA")} pi</strong>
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

            {/* Totals */}
            <div className="bom-totals">
                <div className="bom-total-chip">
                    <span>{lang === "en" ? "Total floor" : "Plancher total"}</span>
                    <strong>{totals.floorSf.toLocaleString("fr-CA")} pi²</strong>
                </div>
                <div className="bom-total-chip">
                    <span>{lang === "en" ? "Total walls" : "Murs total"}</span>
                    <strong>{totals.wallSfTotal.toLocaleString("fr-CA")} pi²</strong>
                </div>
                <div className="bom-total-chip">
                    <span>{lang === "en" ? "Ceiling" : "Plafond"}</span>
                    <strong>{totals.ceilingSf.toLocaleString("fr-CA")} pi²</strong>
                </div>
                <div className="bom-total-chip">
                    <span>{lang === "en" ? "Doors / Windows" : "Portes / Fenêtres"}</span>
                    <strong>{totals.doorCount} / {totals.windowCount}</strong>
                </div>
            </div>

            {/* Materials by category — accordion */}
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
                                <span>{group.category}</span>
                                <span className="bom-category-count">{group.items.length}</span>
                            </button>
                            {isOpen && (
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
                                        {group.items.map((item) => (
                                            <tr key={`${group.category}-${item.name}`}>
                                                <td>{item.name}</td>
                                                <td>{formatNumber(item.quantity, item.unit)}</td>
                                                <td>{item.unit}</td>
                                                <td>{Math.round((item.wasteFactor - 1) * 100)}%</td>
                                                <td><strong>{formatNumber(item.orderedQuantity, item.unit)}</strong></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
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
}

export default BomPanel;
