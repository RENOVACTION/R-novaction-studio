import { useEffect, useMemo, useState } from "react";
import { loadMaterialLibrary, removeMaterial, getCategories } from "./materialLibrary.js";

function formatCAD(n) {
    const v = Number(n) || 0;
    return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" }).format(v);
}

export default function MaterialLibraryModal({ userId, language, onClose, onPick }) {
    const [items, setItems] = useState(() => loadMaterialLibrary(userId));
    const [activeCategory, setActiveCategory] = useState("__all__");
    const [search, setSearch] = useState("");

    useEffect(() => { setItems(loadMaterialLibrary(userId)); }, [userId]);

    const categories = useMemo(() => getCategories(items), [items]);

    const filtered = useMemo(() => {
        const term = search.trim().toLowerCase();
        return items
            .filter((it) => activeCategory === "__all__" || (it.category || "").trim() === activeCategory)
            .filter((it) => !term
                || (it.description || "").toLowerCase().includes(term)
                || (it.category || "").toLowerCase().includes(term)
                || (it.merchantUrl || "").toLowerCase().includes(term))
            .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }, [items, activeCategory, search]);

    const handleRemove = (id) => {
        const msg = language === "en" ? "Remove this item from the library?" : "Retirer cet item de la bibliothèque ?";
        if (!window.confirm(msg)) return;
        setItems(removeMaterial(userId, id));
    };

    return (
        <div className="material-library-overlay" onClick={onClose}>
            <div className="material-library-modal" onClick={(e) => e.stopPropagation()}>
                <header className="material-library-header">
                    <h3>{language === "en" ? "Material Library" : "Bibliothèque de matériaux"}</h3>
                    <button type="button" className="material-library-close" onClick={onClose} aria-label="Close">×</button>
                </header>
                <div className="material-library-toolbar">
                    <input
                        type="search"
                        className="material-library-search"
                        placeholder={language === "en" ? "Search…" : "Rechercher…"}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
                <div className="material-library-categories">
                    <button
                        type="button"
                        className={`material-library-cat-chip ${activeCategory === "__all__" ? "is-active" : ""}`}
                        onClick={() => setActiveCategory("__all__")}
                    >
                        {language === "en" ? "All" : "Toutes"} ({items.length})
                    </button>
                    {categories.map((cat) => {
                        const count = items.filter((x) => (x.category || "").trim() === cat).length;
                        return (
                            <button
                                key={cat}
                                type="button"
                                className={`material-library-cat-chip ${activeCategory === cat ? "is-active" : ""}`}
                                onClick={() => setActiveCategory(cat)}
                            >
                                {cat} ({count})
                            </button>
                        );
                    })}
                </div>
                <div className="material-library-grid">
                    {filtered.length === 0 ? (
                        <p className="material-library-empty">
                            {language === "en"
                                ? "No saved materials yet. Items you add to a submission are saved here automatically."
                                : "Aucun matériau enregistré. Les items que tu ajoutes dans une soumission sont enregistrés ici automatiquement."}
                        </p>
                    ) : filtered.map((item) => (
                        <article key={item.id} className="material-library-card">
                            <div className="material-library-thumb">
                                {item.imageUrl
                                    ? <img src={item.imageUrl} alt={item.description} />
                                    : <div className="material-library-thumb-placeholder">▪</div>}
                            </div>
                            <div className="material-library-body">
                                {item.category && <p className="material-library-cat">{item.category}</p>}
                                <p className="material-library-desc">{item.description || "—"}</p>
                                {item.price > 0 && <p className="material-library-price">{formatCAD(item.price)}</p>}
                                {item.merchantUrl && (
                                    <a className="material-library-url" href={item.merchantUrl} target="_blank" rel="noopener noreferrer">
                                        {(() => { try { return new URL(item.merchantUrl).hostname.replace("www.", ""); } catch (_e) { return item.merchantUrl.slice(0, 30); } })()}
                                    </a>
                                )}
                            </div>
                            <footer className="material-library-actions">
                                <button
                                    type="button"
                                    className="material-library-add-btn"
                                    onClick={() => onPick(item)}
                                >
                                    + {language === "en" ? "Add" : "Ajouter"}
                                </button>
                                <button
                                    type="button"
                                    className="material-library-del-btn"
                                    onClick={() => handleRemove(item.id)}
                                    title={language === "en" ? "Delete from library" : "Supprimer de la bibliothèque"}
                                >🗑</button>
                            </footer>
                        </article>
                    ))}
                </div>
            </div>
        </div>
    );
}
