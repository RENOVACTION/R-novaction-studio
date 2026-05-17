import { memo, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { translateUiLabel } from "../i18n.js";
import { SUPPORTED_PROJECT_ROOM_KINDS } from "../roomKindRegistry.js";
import { formatRoomKindLabel } from "../roomKindMetadata.js";

function PremiumSelect({
    selectId,
    value,
    values,
    tx,
    isOpen,
    onToggle,
    onSelect
}) {
    const rootRef = useRef(null);
    const triggerRef = useRef(null);
    const menuRef = useRef(null);
    const [menuDirection, setMenuDirection] = useState("down");
    const [menuGeometry, setMenuGeometry] = useState({ left: 0, top: 0, width: 244, maxHeight: 280 });
    const selectedLabel = tx(value || values[0] || "");

    useEffect(() => {
        if (!isOpen) {
            return undefined;
        }

        let rafId = null;
        const updateDirection = () => {
            if (!triggerRef.current) {
                return;
            }

            const triggerRect = triggerRef.current.getBoundingClientRect();
            const estimatedMenuHeight = Math.min(values.length * 42 + 18, 280);
            const availableBelow = window.innerHeight - triggerRect.bottom;
            const availableAbove = triggerRect.top;
            const nextDirection = availableBelow < estimatedMenuHeight && availableAbove > availableBelow ? "up" : "down";
            const desiredWidth = Math.max(triggerRect.width, 220);
            const width = Math.min(desiredWidth, window.innerWidth - 24);
            const left = Math.max(12, Math.min(triggerRect.left, window.innerWidth - width - 12));
            const top = nextDirection === "up"
                ? Math.max(12, triggerRect.top - estimatedMenuHeight - 8)
                : Math.min(window.innerHeight - estimatedMenuHeight - 12, triggerRect.bottom + 8);
            const maxHeight = nextDirection === "up"
                ? Math.max(140, triggerRect.top - 20)
                : Math.max(140, window.innerHeight - triggerRect.bottom - 20);

            setMenuDirection(nextDirection);
            setMenuGeometry({
                left,
                top,
                width,
                maxHeight: Math.min(estimatedMenuHeight, maxHeight)
            });
        };

        const handlePointerDown = (event) => {
            if (!rootRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) {
                onToggle(false);
            }
        };

        const handleEscape = (event) => {
            if (event.key === "Escape") {
                onToggle(false);
                triggerRef.current?.focus();
            }
        };

        updateDirection();
        const scheduleUpdate = () => {
            if (rafId !== null) {
                return;
            }
            rafId = window.requestAnimationFrame(() => {
                rafId = null;
                updateDirection();
            });
        };
        window.addEventListener("resize", scheduleUpdate);
        window.addEventListener("scroll", scheduleUpdate, true);
        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleEscape);

        return () => {
            if (rafId !== null) {
                window.cancelAnimationFrame(rafId);
            }
            window.removeEventListener("resize", scheduleUpdate);
            window.removeEventListener("scroll", scheduleUpdate, true);
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleEscape);
        };
    }, [isOpen, onToggle, values.length]);

    return (
        <div className={isOpen ? "premium-select is-open" : "premium-select"} ref={rootRef}>
            <button
                aria-controls={`${selectId}-listbox`}
                aria-expanded={isOpen}
                className="premium-select-trigger"
                id={selectId}
                onClick={() => onToggle(!isOpen)}
                ref={triggerRef}
                type="button"
            >
                <span className="premium-select-value">{selectedLabel}</span>
                <span aria-hidden="true" className="premium-select-chevron" />
            </button>
            {isOpen && typeof document !== "undefined" ? createPortal(
                <div
                    className={menuDirection === "up" ? "premium-select-menu premium-select-menu-up" : "premium-select-menu premium-select-menu-down"}
                    id={`${selectId}-listbox`}
                    ref={menuRef}
                    role="listbox"
                    style={{
                        left: `${menuGeometry.left}px`,
                        top: `${menuGeometry.top}px`,
                        width: `${menuGeometry.width}px`,
                        maxHeight: `${menuGeometry.maxHeight}px`
                    }}
                >
                    {values.map((optionValue) => {
                        const isSelected = optionValue === value;

                        return (
                            <button
                                aria-selected={isSelected}
                                className={isSelected ? "premium-select-option is-selected" : "premium-select-option"}
                                key={optionValue}
                                onClick={() => {
                                    onSelect(optionValue);
                                    onToggle(false);
                                }}
                                role="option"
                                type="button"
                            >
                                <span>{tx(optionValue)}</span>
                                {isSelected ? <span aria-hidden="true" className="premium-select-option-mark" /> : null}
                            </button>
                        );
                    })}
                </div>,
                document.body
            ) : null}
        </div>
    );
}

function renderSelectionField({
    roomKind,
    categoryName,
    values,
    selections,
    getDisplayCategoryName,
    isMultiSelectField,
    onMultiSelectionToggle,
    onSelectionChange,
    openSelectKey,
    setOpenSelectKey,
    shouldHideBathroomField,
    bathroomPaletteHidesTileColors,
    language
}) {
    const tx = (value) => translateUiLabel(language, value);
    if (roomKind === "bathroom" && shouldHideBathroomField(categoryName, selections.bathroom)) {
        return null;
    }

    const currentValue = selections[roomKind][categoryName];
    const isMultiSelect = isMultiSelectField(roomKind, categoryName);
    const activeCount = Array.isArray(currentValue) ? currentValue.filter(Boolean).length : (currentValue ? 1 : 0);
    const fieldKey = `${roomKind}-${categoryName}`;
    const summaryLabel = language === "en"
        ? `${activeCount} active`
        : `${activeCount} actif${activeCount > 1 ? "s" : ""}`;

    return (
        <article className={isMultiSelect ? "field design-field-card design-field-card-multi" : "field design-field-card"} key={categoryName}>
            <div className="design-field-card-header">
                <label htmlFor={`${roomKind}-${categoryName}`}>{tx(getDisplayCategoryName(roomKind, categoryName))}</label>
                {isMultiSelect ? <span className="shape-indicator-pill design-field-status">{summaryLabel}</span> : null}
            </div>
            {isMultiSelect ? (
                <div className="multi-select-group" id={`${roomKind}-${categoryName}`}>
                    {values.map((value) => (
                        <label className="multi-select-option" key={value}>
                            <input
                                checked={Array.isArray(selections[roomKind][categoryName]) && selections[roomKind][categoryName].includes(value)}
                                onChange={() => onMultiSelectionToggle(roomKind, categoryName, value)}
                                type="checkbox"
                            />
                            <span aria-hidden="true" className="multi-select-checkmark" />
                            <span className="multi-select-label">{tx(value)}</span>
                        </label>
                    ))}
                </div>
            ) : (
                <PremiumSelect
                    isOpen={openSelectKey === fieldKey}
                    onSelect={(nextValue) => onSelectionChange(roomKind, categoryName, nextValue)}
                    onToggle={(nextOpen) => setOpenSelectKey(nextOpen ? fieldKey : null)}
                    selectId={fieldKey}
                    tx={tx}
                    value={selections[roomKind][categoryName]}
                    values={values}
                />
            )}
            {roomKind === "bathroom" && categoryName === "Palettes" && bathroomPaletteHidesTileColors(selections.bathroom) ? (
                <p className="input-help">{tx("Une palette est sélectionnée. Toutes les sélections de tuiles sont masquées pour éviter les contradictions.")}</p>
            ) : null}
        </article>
    );
}

function DesignOptionsSection(props) {
    const {
        activeDesignSection,
        setActiveDesignSection,
        designConfig,
        isEmbedded = false,
        isCatalogExpanded = false,
        selections,
        language,
        onApplyPreset,
        onGenerateInspiration,
        onOpenGeneratePanel,
        secondaryActionLabel,
        onToggleCatalogExpanded,
        quickStartPresets = [],
        selectedPresetId = "",
        selectedModelProfile = "seedream",
        isGenerating = false
    } = props;
    const [openSelectKey, setOpenSelectKey] = useState(null);
    const [roomPickerOpen, setRoomPickerOpen] = useState(false);
    const tx = (value) => translateUiLabel(language, value);
    const activeRoomConfig = designConfig[activeDesignSection] || {};
    const activeRoomSelections = selections[activeDesignSection] || {};
    const focusCategories = activeDesignSection === "kitchen"
        ? ["Styles", "Palettes", "Armoires", "Comptoirs", "Dosserets"]
        : activeDesignSection === "bathroom"
            ? ["Styles", "Palettes", "Type de base", "Type de comptoir", "Douches"]
            : Object.keys(activeRoomConfig).slice(0, 5);
    const activeCategories = Object.entries(activeRoomConfig).filter(([categoryName]) => {
        if (activeDesignSection !== "bathroom") {
            return true;
        }

        return !props.shouldHideBathroomField(categoryName, selections.bathroom);
    });
    const quickStartCategorySet = new Set(focusCategories);
    const visibleCategories = activeCategories;
    const selectedCount = Object.entries(activeRoomSelections).reduce((count, [, value]) => {
        if (Array.isArray(value)) {
            return count + value.filter(Boolean).length;
        }

        return count + (value ? 1 : 0);
    }, 0);
    const activeRoomTitle = formatRoomKindLabel(activeDesignSection, language);
    const activePreset = quickStartPresets.find((preset) => preset.id === selectedPresetId) || null;
    const activePresetLabel = activePreset ? tx(activePreset.name) : (language === "en" ? "Manual selection" : "Sélection manuelle");
    const previewImageUrl = String(props.previewImageUrl || "").trim();
    const previewImageUpdatedAt = String(props.previewImageUpdatedAt || "").trim();
    const designSummaryItems = [
        {
            label: language === "en" ? "Collection" : "Collection",
            value: language === "en" ? `${activeCategories.length} families` : `${activeCategories.length} familles`
        },
        {
            label: language === "en" ? "Selection" : "Sélection",
            value: language === "en" ? `${selectedCount} picks` : `${selectedCount} choix`
        },
        {
            label: language === "en" ? "Mode" : "Mode",
            value: activePresetLabel
        }
    ];
    const quickStartSecondaryLabel = language === "en"
        ? "AI retouch"
        : "Retouches IA";
    const presetEyebrow = language === "en" ? "Style loadouts" : "Loadouts de style";
    const inspirationButtonLabel = isGenerating
        ? (language === "en" ? "Generating..." : "Génération...")
        : (language === "en" ? "Generate" : "Générer");
    const secondaryButtonLabel = secondaryActionLabel || quickStartSecondaryLabel;

    return (
        <section className={isEmbedded ? "design-section design-section-workbench design-section-embedded" : "design-section design-section-workbench"}>
            <div className="design-workspace design-workspace-focused">
                <div className="design-board design-board-full">
                    <div className="design-board-shell">
                        <div className="design-board-header">
                            <div className="design-board-copy">
                                <h2>{tx("Finitions et style")}</h2>
                            </div>
                        </div>

                        <div className="design-board-surface">
                            <div className="design-board-topbar">
                                <div className="design-board-topbar-primary">
                                    <div className="design-toggle-bar" role="tablist" aria-label={tx("Choix de la zone de design")}>
                                        {roomPickerOpen ? (
                                            SUPPORTED_PROJECT_ROOM_KINDS.map((rk) => (
                                                <button
                                                    key={rk}
                                                    aria-selected={activeDesignSection === rk}
                                                    className={activeDesignSection === rk ? "active design-toggle-button" : "design-toggle-button"}
                                                    onClick={() => { setActiveDesignSection(rk); setRoomPickerOpen(false); }}
                                                    role="tab"
                                                    type="button"
                                                >
                                                    {formatRoomKindLabel(rk, language)}
                                                </button>
                                            ))
                                        ) : (
                                            <button
                                                className="active design-toggle-button"
                                                onClick={() => setRoomPickerOpen(true)}
                                                type="button"
                                            >
                                                {formatRoomKindLabel(activeDesignSection, language)}
                                                <span className="room-picker-chevron" aria-hidden="true"> ▾</span>
                                            </button>
                                        )}
                                    </div>
                                    <div className="design-board-actions">
                                        <button className="secondary-action-button" onClick={() => onOpenGeneratePanel?.()} type="button">
                                            {secondaryButtonLabel}
                                        </button>
                                        <button className="generate-button" disabled={isGenerating} onClick={() => onGenerateInspiration?.(activeDesignSection)} type="button">
                                            {inspirationButtonLabel}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="design-board-stage design-board-stage-readable">
                                {isEmbedded ? (
                                    <section className={previewImageUrl ? "options-card design-preview-card" : "options-card design-preview-card is-empty"}>
                                        <div className="design-preview-card-header">
                                            <div>
                                                <p className="panel-eyebrow">{language === "en" ? "Active render" : "Rendu actif"}</p>
                                                <h3>{language === "en" ? `${activeRoomTitle} preview` : `Aperçu ${activeRoomTitle.toLowerCase()}`}</h3>
                                            </div>
                                            {previewImageUpdatedAt ? (
                                                <span className="shape-indicator-pill design-meta-pill">{previewImageUpdatedAt}</span>
                                            ) : null}
                                        </div>
                                        {previewImageUrl ? (
                                            <div className="design-preview-media-shell">
                                                <img
                                                    alt={language === "en" ? `Latest generated ${activeRoomTitle.toLowerCase()} render` : `Dernier rendu généré ${activeRoomTitle.toLowerCase()}`}
                                                    className="design-preview-media"
                                                    src={previewImageUrl}
                                                />
                                            </div>
                                        ) : (
                                            <p className="input-help design-preview-empty-copy">
                                                {language === "en"
                                                    ? "Generate an inspiration image or retouch a photo to keep the visual visible here while you adjust finishes."
                                                    : "Génère une image d'inspiration ou retouche une photo pour garder le visuel visible ici pendant l'ajustement des finitions."}
                                            </p>
                                        )}
                                    </section>
                                ) : null}
                                <section className={`options-card design-catalog-card design-catalog-card-full design-catalog-card-room-${activeDesignSection}`} role="tabpanel">
                                    <div className="design-catalog-header">
                                        <div>
                                            <h3>{tx(activeRoomTitle)}</h3>
                                        </div>
                                        <div className={`design-catalog-pills design-catalog-pills-room-${activeDesignSection}`}>
                                            {designSummaryItems.map((item) => (
                                                <span className="shape-indicator-pill design-meta-pill" key={item.label}>
                                                    <small>{tx(item.label)}</small>
                                                    <strong>{tx(item.value)}</strong>
                                                </span>
                                            ))}
                                            <span className="shape-indicator-pill design-meta-pill design-meta-pill-accent">
                                                <small>{language === "en" ? "Render" : "Rendu"}</small>
                                                <strong>{selectedModelProfile === "nano" ? "Nano" : selectedModelProfile === "seedream" ? "Seedream" : "Flux"}</strong>
                                            </span>
                                        </div>
                                    </div>
                                    <div className="options-grid design-options-grid-premium">
                                        {visibleCategories.map(([categoryName, values]) => renderSelectionField({
                                            roomKind: activeDesignSection,
                                            categoryName,
                                            openSelectKey,
                                            setOpenSelectKey,
                                            values,
                                            language,
                                            ...props
                                        }))}
                                    </div>
                                </section>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}

export default memo(DesignOptionsSection);
