import React, { useEffect, useState, useCallback } from "react";

/**
 * Petit bouton flottant "retour en haut" qui apparaît dès que l'utilisateur
 * a scrollé d'au moins ~600px. Utile pour les vues longues (estimé,
 * soumission, facture). Aspect dark glass cohérent avec le thème.
 */
export default function BackToTopButton({ threshold = 600, language = "fr" }) {
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        const onScroll = () => {
            const y = window.scrollY || window.pageYOffset || 0;
            setVisible(y > threshold);
        };
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, [threshold]);

    const handleClick = useCallback(() => {
        try {
            window.scrollTo({ top: 0, behavior: "smooth" });
        } catch {
            window.scrollTo(0, 0);
        }
    }, []);

    if (!visible) return null;

    const label = language === "en" ? "Back to top" : "Retour en haut";

    return (
        <button
            type="button"
            onClick={handleClick}
            aria-label={label}
            title={label}
            style={{
                position: "fixed",
                right: "24px",
                bottom: "28px",
                width: "48px",
                height: "48px",
                borderRadius: "50%",
                border: "1px solid rgba(255,255,255,0.18)",
                background: "rgba(20,22,28,0.78)",
                backdropFilter: "blur(10px)",
                WebkitBackdropFilter: "blur(10px)",
                color: "#f4f5f7",
                cursor: "pointer",
                boxShadow: "0 6px 18px rgba(0,0,0,0.35)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "20px",
                lineHeight: 1,
                zIndex: 9000,
                transition: "transform 120ms ease, background 120ms ease"
            }}
            onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.background = "rgba(34,38,46,0.9)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.background = "rgba(20,22,28,0.78)"; }}
        >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 15l6-6 6 6" />
            </svg>
        </button>
    );
}
