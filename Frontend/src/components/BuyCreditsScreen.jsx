import { useState, useEffect } from "react";

const OVERLAY_STYLE = {
    position: "fixed",
    inset: 0,
    zIndex: 9000,
    background: "rgba(31, 23, 16, 0.45)",
    backdropFilter: "blur(6px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "24px",
    fontFamily: '"Segoe UI", sans-serif'
};

const PANEL_STYLE = {
    width: "100%",
    maxWidth: "720px",
    background: "#fff",
    borderRadius: "16px",
    padding: "36px 32px 28px",
    boxShadow: "0 8px 40px rgba(31, 23, 16, 0.15)",
    maxHeight: "90vh",
    overflowY: "auto"
};

const HEADING_STYLE = {
    margin: "0 0 4px",
    fontSize: "22px",
    fontWeight: 700,
    color: "#1f1710",
    textAlign: "center"
};

const SUBHEADING_STYLE = {
    margin: "0 0 28px",
    fontSize: "14px",
    color: "#7a6e5f",
    textAlign: "center"
};

const GRID_STYLE = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: "16px",
    marginBottom: "20px"
};

const CARD_STYLE = {
    border: "2px solid #e8e0d4",
    borderRadius: "14px",
    padding: "24px 20px",
    textAlign: "center",
    transition: "border-color 0.15s, box-shadow 0.15s",
    cursor: "pointer",
    background: "#faf7f2"
};

const CARD_SELECTED_BORDER = "2px solid #2d6a4f";
const CARD_SELECTED_SHADOW = "0 0 0 3px rgba(45, 106, 79, 0.15)";

const CARD_NAME_STYLE = {
    margin: "0 0 4px",
    fontSize: "18px",
    fontWeight: 700,
    color: "#1f1710"
};

const CARD_CREDITS_STYLE = {
    margin: "0 0 4px",
    fontSize: "28px",
    fontWeight: 800,
    color: "#2d6a4f"
};

const CARD_CREDITS_LABEL_STYLE = {
    margin: "0 0 10px",
    fontSize: "13px",
    color: "#7a6e5f"
};

const CARD_PRICE_STYLE = {
    margin: 0,
    fontSize: "20px",
    fontWeight: 700,
    color: "#1f1710"
};

const CARD_UNIT_STYLE = {
    display: "block",
    fontSize: "12px",
    color: "#9a8e7f",
    marginTop: "4px"
};

const BUY_BUTTON_STYLE = {
    width: "100%",
    padding: "14px",
    border: "none",
    borderRadius: "999px",
    fontSize: "16px",
    fontWeight: 700,
    cursor: "pointer",
    background: "#2d6a4f",
    color: "#fff",
    marginTop: "4px",
    transition: "opacity 0.15s"
};

const CLOSE_BUTTON_STYLE = {
    width: "100%",
    padding: "10px",
    border: "none",
    borderRadius: "999px",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    background: "transparent",
    color: "#7a6e5f",
    marginTop: "8px"
};

const ERROR_STYLE = {
    background: "#fef2f2",
    color: "#991b1b",
    padding: "10px 14px",
    borderRadius: "8px",
    fontSize: "13px",
    marginBottom: "16px",
    textAlign: "center"
};

const BADGE_POPULAR_STYLE = {
    display: "inline-block",
    background: "#2d6a4f",
    color: "#fff",
    fontSize: "11px",
    fontWeight: 700,
    padding: "2px 10px",
    borderRadius: "999px",
    marginBottom: "8px",
    letterSpacing: "0.3px"
};

export default function BuyCreditsScreen({ onClose, requestProjectApi }) {
    const [packs, setPacks] = useState([]);
    const [selectedPackId, setSelectedPackId] = useState("pro");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const { result } = await requestProjectApi("/api/billing/packs");
                if (!cancelled && Array.isArray(result.packs)) {
                    setPacks(result.packs);
                }
            } catch {
                if (!cancelled) setPacks([]);
            }
        })();
        return () => { cancelled = true; };
    }, [requestProjectApi]);

    async function handleBuy() {
        if (!selectedPackId) return;
        setLoading(true);
        setError("");

        try {
            const { result } = await requestProjectApi("/api/billing/create-checkout-session", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ packId: selectedPackId })
            });

            if (result.url) {
                window.location.href = result.url;
            } else {
                setError("Impossible de démarrer le paiement. Réessayez.");
            }
        } catch (err) {
            setError(err?.message || "Erreur lors de la création de la session de paiement.");
        } finally {
            setLoading(false);
        }
    }

    function formatPrice(cents) {
        return (cents / 100).toFixed(2).replace(".", ",") + " $";
    }

    function unitPrice(cents, credits) {
        return (cents / 100 / credits).toFixed(2).replace(".", ",") + " $/crédit";
    }

    return (
        <div style={OVERLAY_STYLE} onClick={onClose} role="dialog" aria-modal="true" aria-label="Acheter des crédits">
            <div style={PANEL_STYLE} onClick={(e) => e.stopPropagation()}>
                <h2 style={HEADING_STYLE}>Acheter des crédits</h2>
                <p style={SUBHEADING_STYLE}>Chaque génération IA consomme 1 crédit. Choisissez le forfait qui convient à vos projets.</p>

                {error ? <div style={ERROR_STYLE}>{error}</div> : null}

                <div style={GRID_STYLE}>
                    {packs.map((pack) => {
                        const isSelected = selectedPackId === pack.id;
                        return (
                            <div
                                key={pack.id}
                                style={{
                                    ...CARD_STYLE,
                                    border: isSelected ? CARD_SELECTED_BORDER : CARD_STYLE.border,
                                    boxShadow: isSelected ? CARD_SELECTED_SHADOW : "none"
                                }}
                                onClick={() => setSelectedPackId(pack.id)}
                                role="button"
                                tabIndex={0}
                                aria-pressed={isSelected}
                                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setSelectedPackId(pack.id); }}
                            >
                                {pack.id === "pro" ? <span style={BADGE_POPULAR_STYLE}>POPULAIRE</span> : null}
                                <p style={CARD_NAME_STYLE}>{pack.name}</p>
                                <p style={CARD_CREDITS_STYLE}>{pack.credits}</p>
                                <p style={CARD_CREDITS_LABEL_STYLE}>générations IA</p>
                                <p style={CARD_PRICE_STYLE}>{formatPrice(pack.priceCents)}</p>
                                <span style={CARD_UNIT_STYLE}>{unitPrice(pack.priceCents, pack.credits)}</span>
                            </div>
                        );
                    })}
                </div>

                <button
                    style={{ ...BUY_BUTTON_STYLE, opacity: loading ? 0.6 : 1 }}
                    onClick={handleBuy}
                    disabled={loading || !selectedPackId}
                    type="button"
                >
                    {loading ? "Redirection vers Stripe…" : "Passer au paiement"}
                </button>

                <button style={CLOSE_BUTTON_STYLE} onClick={onClose} type="button">
                    Fermer
                </button>
            </div>
        </div>
    );
}
