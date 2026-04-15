import React, { useState } from "react";
import { supabase } from "../supabaseClient.js";

const CONTAINER_STYLE = {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "linear-gradient(180deg, #f4ecdf 0%, #efe3d1 100%)",
    fontFamily: '"Segoe UI", sans-serif',
    padding: "24px"
};

const CARD_STYLE = {
    width: "100%",
    maxWidth: "400px",
    background: "#fff",
    borderRadius: "16px",
    padding: "40px 32px",
    boxShadow: "0 4px 24px rgba(31, 23, 16, 0.08)"
};

const TITLE_STYLE = {
    margin: "0 0 4px",
    fontSize: "24px",
    fontWeight: 700,
    color: "#1f1710",
    textAlign: "center"
};

const SUBTITLE_STYLE = {
    margin: "0 0 28px",
    fontSize: "14px",
    color: "#7a6e5f",
    textAlign: "center"
};

const LABEL_STYLE = {
    display: "block",
    marginBottom: "6px",
    fontSize: "13px",
    fontWeight: 600,
    color: "#3a3127"
};

const INPUT_STYLE = {
    width: "100%",
    padding: "10px 14px",
    marginBottom: "16px",
    border: "1px solid #d4cbbf",
    borderRadius: "8px",
    fontSize: "15px",
    color: "#1f1710",
    background: "#faf7f2",
    outline: "none",
    boxSizing: "border-box"
};

const BUTTON_STYLE = {
    width: "100%",
    padding: "12px",
    border: "none",
    borderRadius: "999px",
    fontSize: "15px",
    fontWeight: 600,
    cursor: "pointer",
    background: "#1f1710",
    color: "#f8f3ec",
    marginTop: "4px"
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

const SUCCESS_STYLE = {
    background: "#f0fdf4",
    color: "#166534",
    padding: "10px 14px",
    borderRadius: "8px",
    fontSize: "13px",
    marginBottom: "16px",
    textAlign: "center"
};

export default function ResetPasswordScreen({ onDone }) {
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState(false);

    async function handleSubmit(e) {
        e.preventDefault();
        setError("");

        if (!newPassword || !confirmPassword) {
            setError("Les deux champs sont requis.");
            return;
        }

        if (newPassword.length < 6) {
            setError("Le mot de passe doit contenir au moins 6 caractères.");
            return;
        }

        if (newPassword !== confirmPassword) {
            setError("Les mots de passe ne correspondent pas.");
            return;
        }

        setLoading(true);

        try {
            const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });

            if (updateError) {
                setError(updateError.message);
            } else {
                setSuccess(true);
            }
        } catch (err) {
            setError(err.message || "Erreur inattendue.");
        } finally {
            setLoading(false);
        }
    }

    if (success) {
        return (
            <div style={CONTAINER_STYLE}>
                <div style={CARD_STYLE}>
                    <h1 style={TITLE_STYLE}>Rénovaction Studio</h1>
                    <div style={SUCCESS_STYLE}>
                        Mot de passe mis à jour avec succès!
                    </div>
                    <button
                        type="button"
                        style={BUTTON_STYLE}
                        onClick={onDone}
                    >
                        Continuer vers l'application
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div style={CONTAINER_STYLE}>
            <div style={CARD_STYLE}>
                <h1 style={TITLE_STYLE}>Rénovaction Studio</h1>
                <p style={SUBTITLE_STYLE}>Choisissez votre nouveau mot de passe</p>

                {error && <div style={ERROR_STYLE}>{error}</div>}

                <form onSubmit={handleSubmit}>
                    <label style={LABEL_STYLE} htmlFor="new-password">Nouveau mot de passe</label>
                    <input
                        id="new-password"
                        type="password"
                        style={INPUT_STYLE}
                        placeholder="••••••••"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        autoComplete="new-password"
                        autoFocus
                    />

                    <label style={LABEL_STYLE} htmlFor="confirm-password">Confirmer le mot de passe</label>
                    <input
                        id="confirm-password"
                        type="password"
                        style={INPUT_STYLE}
                        placeholder="••••••••"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                    />

                    <button type="submit" style={{ ...BUTTON_STYLE, opacity: loading ? 0.6 : 1 }} disabled={loading}>
                        {loading ? "Chargement..." : "Mettre à jour le mot de passe"}
                    </button>
                </form>
            </div>
        </div>
    );
}
