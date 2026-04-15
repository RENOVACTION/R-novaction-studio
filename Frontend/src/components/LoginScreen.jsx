import React, { useState } from "react";
import { supabase } from "../supabaseClient.js";
import { DEFAULT_API_BASE_URL, getStoredApiBaseUrl } from "../backendConnection.js";
import { getBrowserFingerprint } from "../browserFingerprint.js";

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

const TOGGLE_STYLE = {
    marginTop: "16px",
    textAlign: "center",
    fontSize: "13px",
    color: "#7a6e5f"
};

const LINK_STYLE = {
    background: "none",
    border: "none",
    color: "#2d6a4f",
    fontWeight: 600,
    cursor: "pointer",
    textDecoration: "underline",
    fontSize: "13px",
    padding: 0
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

export default function LoginScreen() {
    const [mode, setMode] = useState("login"); // login | signup | forgot | welcome
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [phone, setPhone] = useState("");
    const [city, setCity] = useState("");
    const [renovationType, setRenovationType] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [successMessage, setSuccessMessage] = useState("");

    async function handleSubmit(e) {
        e.preventDefault();
        setError("");
        setSuccessMessage("");

        if (!supabase) {
            setError("Configuration Supabase manquante. Contactez l'administrateur.");
            return;
        }

        if (!email.trim() || (!password.trim() && mode !== "forgot")) {
            setError(mode === "forgot" ? "Courriel requis." : "Courriel et mot de passe requis.");
            return;
        }

        if (mode !== "forgot" && password.length < 6) {
            setError("Le mot de passe doit contenir au moins 6 caractères.");
            return;
        }

        setLoading(true);

        try {
            if (mode === "forgot") {
                const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
                    redirectTo: window.location.origin
                });

                if (resetError) {
                    setError(resetError.message);
                } else {
                    setSuccessMessage("Courriel de réinitialisation envoyé! Vérifie ta boîte de réception.");
                }
            } else if (mode === "signup") {
                const baseUrl = getStoredApiBaseUrl() || DEFAULT_API_BASE_URL;
                let fingerprint = "";
                try { fingerprint = await getBrowserFingerprint(); } catch { /* ok */ }
                const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: email.trim(), password, fingerprint })
                });
                const signupData = await signupRes.json();

                if (!signupRes.ok) {
                    setError(signupData.error || "Erreur lors de la création du compte.");
                } else {
                    // Show welcome/onboarding step before auto-login
                    setMode("welcome");
                    setError("");
                    setSuccessMessage("");
                }
            } else {
                const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });

                if (signInError) {
                    setError(signInError.message);
                }
            }
        } catch (err) {
            setError(err.message || "Erreur inattendue.");
        } finally {
            setLoading(false);
        }
    }

    async function handleWelcomeSubmit(e) {
        e.preventDefault();
        setError("");

        if (!phone.trim() || !city.trim() || !renovationType.trim()) {
            setError("Tous les champs sont obligatoires pour recevoir vos crédits gratuits.");
            return;
        }

        setLoading(true);

        try {
            const baseUrl = getStoredApiBaseUrl() || DEFAULT_API_BASE_URL;

            // Auto-login first so we get a JWT for the profile endpoint
            const { error: earlySignInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });

            if (earlySignInError) {
                setError(earlySignInError.message);
                return;
            }

            const session = (await supabase.auth.getSession())?.data?.session;
            if (session?.access_token) {
                const profileRes = await fetch(`${baseUrl}/api/auth/profile`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${session.access_token}`
                    },
                    body: JSON.stringify({
                        phone: phone.trim(),
                        city: city.trim(),
                        renovationType: renovationType.trim()
                    })
                });

                const profileData = await profileRes.json();

                if (!profileRes.ok) {
                    setError(profileData.error || "Impossible de sauvegarder le profil.");
                    // Sign out since profile failed — user needs to retry
                    await supabase.auth.signOut();
                    return;
                }
            }
            // Session is active — AuthContext will pick it up
        } catch (err) {
            setError(err.message || "Erreur inattendue.");
        } finally {
            setLoading(false);
        }
    }

    // ── Welcome / onboarding step ──────────────────────────────
    if (mode === "welcome") {
        return (
            <div style={CONTAINER_STYLE}>
                <div style={{ ...CARD_STYLE, maxWidth: "440px" }}>
                    <div style={{ textAlign: "center", marginBottom: "24px" }}>
                        <div style={{
                            display: "inline-flex", alignItems: "center", justifyContent: "center",
                            width: "56px", height: "56px", borderRadius: "50%",
                            background: "linear-gradient(135deg, #2d6a4f, #40916c)", marginBottom: "12px"
                        }}>
                            <span style={{ fontSize: "28px" }}>🎉</span>
                        </div>
                        <h1 style={TITLE_STYLE}>Bienvenue!</h1>
                        <p style={{ ...SUBTITLE_STYLE, margin: "4px 0 0" }}>Votre compte est créé.</p>
                    </div>

                    <div style={{
                        background: "linear-gradient(135deg, #f0fdf4, #dcfce7)",
                        border: "1px solid #bbf7d0",
                        borderRadius: "12px",
                        padding: "16px 20px",
                        marginBottom: "24px",
                        textAlign: "center"
                    }}>
                        <p style={{ margin: "0 0 4px", fontSize: "15px", fontWeight: 700, color: "#166534" }}>
                            🎁 3 générations gratuites offertes!
                        </p>
                        <p style={{ margin: 0, fontSize: "13px", color: "#15803d" }}>
                            Complétez votre profil ci-dessous pour débloquer vos 3 visuels de rénovation IA gratuits.
                        </p>
                    </div>

                    {error && <div style={ERROR_STYLE}>{error}</div>}

                    <form onSubmit={handleWelcomeSubmit}>
                        <label style={LABEL_STYLE} htmlFor="profile-phone">Téléphone <span style={{ color: "#991b1b" }}>*</span></label>
                        <input
                            id="profile-phone"
                            type="tel"
                            style={INPUT_STYLE}
                            placeholder="514-555-1234"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            autoComplete="tel"
                            required
                        />

                        <label style={LABEL_STYLE} htmlFor="profile-city">Ville <span style={{ color: "#991b1b" }}>*</span></label>
                        <input
                            id="profile-city"
                            type="text"
                            style={INPUT_STYLE}
                            placeholder="Montréal, Laval, Québec…"
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            autoComplete="address-level2"
                            required
                        />

                        <label style={LABEL_STYLE} htmlFor="profile-reno-type">Type de rénovation envisagée <span style={{ color: "#991b1b" }}>*</span></label>
                        <select
                            id="profile-reno-type"
                            style={{ ...INPUT_STYLE, cursor: "pointer" }}
                            value={renovationType}
                            onChange={(e) => setRenovationType(e.target.value)}
                            required
                        >
                            <option value="">— Choisir —</option>
                            <option value="cuisine">Cuisine</option>
                            <option value="salle-de-bain">Salle de bain</option>
                            <option value="sous-sol">Sous-sol</option>
                            <option value="salon-sejour">Salon / Séjour</option>
                            <option value="exterieur">Extérieur</option>
                            <option value="complet">Rénovation complète</option>
                            <option value="autre">Autre</option>
                        </select>

                        <button type="submit" style={{ ...BUTTON_STYLE, background: "#2d6a4f", opacity: loading ? 0.6 : 1 }} disabled={loading}>
                            {loading ? "Chargement..." : "Débloquer mes 3 crédits gratuits"}
                        </button>
                    </form>
                </div>
            </div>
        );
    }

    return (
        <div style={CONTAINER_STYLE}>
            <div style={CARD_STYLE}>
                <h1 style={TITLE_STYLE}>Rénovaction Studio</h1>
                <p style={SUBTITLE_STYLE}>
                    {mode === "signup" ? "Créer un compte" : mode === "forgot" ? "Réinitialiser le mot de passe" : "Connectez-vous à votre espace"}
                </p>

                {error && <div style={ERROR_STYLE}>{error}</div>}
                {successMessage && <div style={SUCCESS_STYLE}>{successMessage}</div>}

                <form onSubmit={handleSubmit}>
                    <label style={LABEL_STYLE} htmlFor="auth-email">Courriel</label>
                    <input
                        id="auth-email"
                        type="email"
                        style={INPUT_STYLE}
                        placeholder="vous@exemple.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                        autoFocus
                    />

                    {mode !== "forgot" && (
                        <>
                            <label style={LABEL_STYLE} htmlFor="auth-password">Mot de passe</label>
                            <input
                                id="auth-password"
                                type="password"
                                style={INPUT_STYLE}
                                placeholder="••••••••"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                            />
                        </>
                    )}

                    <button type="submit" style={{ ...BUTTON_STYLE, opacity: loading ? 0.6 : 1 }} disabled={loading}>
                        {loading
                            ? "Chargement..."
                            : mode === "signup" ? "Créer mon compte" : mode === "forgot" ? "Envoyer le lien" : "Se connecter"
                        }
                    </button>
                </form>

                {mode === "login" && (
                    <div style={{ textAlign: "center", marginTop: "12px" }}>
                        <button
                            type="button"
                            style={LINK_STYLE}
                            onClick={() => { setMode("forgot"); setError(""); setSuccessMessage(""); }}
                        >
                            Mot de passe oublié?
                        </button>
                    </div>
                )}

                <div style={TOGGLE_STYLE}>
                    {mode === "forgot" ? (
                        <>
                            <button type="button" style={LINK_STYLE} onClick={() => { setMode("login"); setError(""); setSuccessMessage(""); }}>
                                Retour à la connexion
                            </button>
                        </>
                    ) : mode === "signup" ? (
                        <>
                            Déjà un compte?{" "}
                            <button type="button" style={LINK_STYLE} onClick={() => { setMode("login"); setError(""); setSuccessMessage(""); }}>
                                Se connecter
                            </button>
                        </>
                    ) : (
                        <>
                            Pas encore de compte?{" "}
                            <button type="button" style={LINK_STYLE} onClick={() => { setMode("signup"); setError(""); setSuccessMessage(""); }}>
                                Créer un compte
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
