import React, { useState } from "react";
import { supabase } from "../supabaseClient.js";
import { DEFAULT_API_BASE_URL, getStoredApiBaseUrl } from "../backendConnection.js";
import { getBrowserFingerprint } from "../browserFingerprint.js";
import { LegalModal, LegalFooterLinks } from "./LegalPages.jsx";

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
    const lang = (navigator.language || "").startsWith("en") ? "en" : "fr";
    const [mode, setMode] = useState("login"); // login | signup | forgot | welcome
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [phone, setPhone] = useState("");
    const [city, setCity] = useState("");
    const [postalCode, setPostalCode] = useState("");
    const [province, setProvince] = useState("QC");
    const [renovationType, setRenovationType] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [successMessage, setSuccessMessage] = useState("");
    const [legalPage, setLegalPage] = useState("");
    const [consentEstimate, setConsentEstimate] = useState(false);
    const [consentPromo, setConsentPromo] = useState(false);

    async function handleSubmit(e) {
        e.preventDefault();
        setError("");
        setSuccessMessage("");

        if (!supabase) {
            setError(lang === "en" ? "Supabase configuration missing. Contact the administrator." : "Configuration Supabase manquante. Contactez l'administrateur.");
            return;
        }

        if (!email.trim() || (!password.trim() && mode !== "forgot")) {
            setError(mode === "forgot" ? (lang === "en" ? "Email required." : "Courriel requis.") : (lang === "en" ? "Email and password required." : "Courriel et mot de passe requis."));
            return;
        }

        if (mode !== "forgot" && password.length < 6) {
            setError(lang === "en" ? "Password must be at least 6 characters." : "Le mot de passe doit contenir au moins 6 caractères.");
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
                    setSuccessMessage(lang === "en" ? "Reset email sent! Check your inbox." : "Courriel de réinitialisation envoyé! Vérifie ta boîte de réception.");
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
                    setError(signupData.error || (lang === "en" ? "Error creating account." : "Erreur lors de la création du compte."));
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
            setError(err.message || (lang === "en" ? "Unexpected error." : "Erreur inattendue."));
        } finally {
            setLoading(false);
        }
    }

    async function handleWelcomeSubmit(e) {
        e.preventDefault();
        setError("");

        if (!phone.trim() || !city.trim() || !renovationType.trim()) {
            setError(lang === "en" ? "All fields are required to receive your free credits." : "Tous les champs sont obligatoires pour recevoir vos crédits gratuits.");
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
                        province: province.trim(),
                        city: city.trim(),
                        postalCode: postalCode.trim(),
                        renovationType: renovationType.trim(),
                        consentEstimate,
                        consentPromo
                    })
                });

                const profileData = await profileRes.json();

                if (!profileRes.ok) {
                    setError(profileData.error || (lang === "en" ? "Unable to save profile." : "Impossible de sauvegarder le profil."));
                    // Sign out since profile failed — user needs to retry
                    await supabase.auth.signOut();
                    return;
                }
            }
            // Session is active — AuthContext will pick it up
        } catch (err) {
            setError(err.message || (lang === "en" ? "Unexpected error." : "Erreur inattendue."));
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
                        <h1 style={TITLE_STYLE}>{lang === "en" ? "Welcome!" : "Bienvenue!"}</h1>
                        <p style={{ ...SUBTITLE_STYLE, margin: "4px 0 0" }}>{lang === "en" ? "Your account is created." : "Votre compte est créé."}</p>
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
                                                        🎁 {lang === "en" ? "3 free generations included!" : "3 générations gratuites offertes!"}
                        </p>
                        <p style={{ margin: 0, fontSize: "13px", color: "#15803d" }}>
                            {lang === "en" ? "Complete your profile below to unlock your 3 free AI renovation visuals." : "Complétez votre profil ci-dessous pour débloquer vos 3 visuels de rénovation IA gratuits."}
                        </p>
                    </div>

                    {error && <div style={ERROR_STYLE}>{error}</div>}

                    <form onSubmit={handleWelcomeSubmit}>
                        <label style={LABEL_STYLE} htmlFor="profile-phone">{lang === "en" ? "Phone" : "Téléphone"} <span style={{ color: "#991b1b" }}>*</span></label>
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

                        <label style={LABEL_STYLE} htmlFor="profile-province">{lang === "en" ? "Province" : "Province"} <span style={{ color: "#991b1b" }}>*</span></label>
                        <select
                            id="profile-province"
                            style={{ ...INPUT_STYLE, cursor: "pointer" }}
                            value={province}
                            onChange={(e) => setProvince(e.target.value)}
                            required
                        >
                            <option value="QC">Québec</option>
                            <option value="ON">Ontario</option>
                            <option value="BC">{lang === "en" ? "British Columbia" : "Colombie-Britannique"}</option>
                            <option value="AB">Alberta</option>
                            <option value="NS">{lang === "en" ? "Nova Scotia" : "Nouvelle-Écosse"}</option>
                            <option value="NB">{lang === "en" ? "New Brunswick" : "Nouveau-Brunswick"}</option>
                            <option value="MB">Manitoba</option>
                            <option value="SK">Saskatchewan</option>
                            <option value="PE">{lang === "en" ? "Prince Edward Island" : "Île-du-Prince-Édouard"}</option>
                            <option value="NL">{lang === "en" ? "Newfoundland and Labrador" : "Terre-Neuve-et-Labrador"}</option>
                        </select>

                        <label style={LABEL_STYLE} htmlFor="profile-city">{lang === "en" ? "City" : "Ville"} <span style={{ color: "#991b1b" }}>*</span></label>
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

                        <label style={LABEL_STYLE} htmlFor="profile-postal">{lang === "en" ? "Postal code" : "Code postal"}</label>
                        <input
                            id="profile-postal"
                            type="text"
                            style={INPUT_STYLE}
                            placeholder="H2X 1Y4"
                            value={postalCode}
                            onChange={(e) => setPostalCode(e.target.value.toUpperCase().slice(0, 7))}
                            autoComplete="postal-code"
                        />

                        <label style={LABEL_STYLE} htmlFor="profile-reno-type">{lang === "en" ? "Planned renovation type" : "Type de rénovation envisagée"} <span style={{ color: "#991b1b" }}>*</span></label>
                        <select
                            id="profile-reno-type"
                            style={{ ...INPUT_STYLE, cursor: "pointer" }}
                            value={renovationType}
                            onChange={(e) => setRenovationType(e.target.value)}
                            required
                        >
                            <option value="">{lang === "en" ? "— Choose —" : "— Choisir —"}</option>
                            <option value="cuisine">{lang === "en" ? "Kitchen" : "Cuisine"}</option>
                            <option value="salle-de-bain">{lang === "en" ? "Bathroom" : "Salle de bain"}</option>
                            <option value="sous-sol">{lang === "en" ? "Basement" : "Sous-sol"}</option>
                            <option value="salon-sejour">{lang === "en" ? "Living room" : "Salon / Séjour"}</option>
                            <option value="exterieur">{lang === "en" ? "Exterior" : "Extérieur"}</option>
                            <option value="complet">{lang === "en" ? "Full renovation" : "Rénovation complète"}</option>
                            <option value="autre">{lang === "en" ? "Other" : "Autre"}</option>
                        </select>

                        <div style={{ margin: "8px 0 16px", display: "flex", flexDirection: "column", gap: "10px" }}>
                            <label style={{ display: "flex", alignItems: "flex-start", gap: "8px", fontSize: "13px", color: "#3a3127", cursor: "pointer", lineHeight: 1.4 }}>
                                <input type="checkbox" checked={consentEstimate} onChange={(e) => setConsentEstimate(e.target.checked)} style={{ marginTop: "2px", accentColor: "#2d6a4f" }} />
                                {lang === "en" ? "I'd like to be contacted for a free professional estimate" : "J'aimerais être contacté(e) pour une soumission professionnelle gratuite"}
                            </label>
                            <label style={{ display: "flex", alignItems: "flex-start", gap: "8px", fontSize: "13px", color: "#3a3127", cursor: "pointer", lineHeight: 1.4 }}>
                                <input type="checkbox" checked={consentPromo} onChange={(e) => setConsentPromo(e.target.checked)} style={{ marginTop: "2px", accentColor: "#2d6a4f" }} />
                                {lang === "en" ? "Send me promotions and renovation tips" : "Envoyez-moi des promotions et conseils de rénovation"}
                            </label>
                        </div>

                        <button type="submit" style={{ ...BUTTON_STYLE, background: "#2d6a4f", opacity: loading ? 0.6 : 1 }} disabled={loading}>
                            {loading ? (lang === "en" ? "Loading..." : "Chargement...") : (lang === "en" ? "Unlock my 3 free credits" : "Débloquer mes 3 crédits gratuits")}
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
                    {mode === "signup" ? (lang === "en" ? "Create an account" : "Créer un compte") : mode === "forgot" ? (lang === "en" ? "Reset password" : "Réinitialiser le mot de passe") : (lang === "en" ? "Sign in to your workspace" : "Connectez-vous à votre espace")}
                </p>

                {error && <div style={ERROR_STYLE}>{error}</div>}
                {successMessage && <div style={SUCCESS_STYLE}>{successMessage}</div>}

                <form onSubmit={handleSubmit}>
                    <label style={LABEL_STYLE} htmlFor="auth-email">{lang === "en" ? "Email" : "Courriel"}</label>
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
                            <label style={LABEL_STYLE} htmlFor="auth-password">{lang === "en" ? "Password" : "Mot de passe"}</label>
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
                            ? (lang === "en" ? "Loading..." : "Chargement...")
                            : mode === "signup" ? (lang === "en" ? "Create my account" : "Créer mon compte") : mode === "forgot" ? (lang === "en" ? "Send reset link" : "Envoyer le lien") : (lang === "en" ? "Sign in" : "Se connecter")
                        }
                    </button>
                    {mode === "signup" && (
                        <p style={{ fontSize: "11px", color: "#9a8e7f", textAlign: "center", marginTop: "10px", lineHeight: 1.5 }}>
                            {lang === "en" ? "By creating an account, you agree to our " : "En créant un compte, vous acceptez nos "}
                            <button type="button" onClick={() => setLegalPage("terms")} style={{ background: "none", border: "none", color: "#7a6e5f", cursor: "pointer", fontSize: "11px", textDecoration: "underline", padding: 0 }}>
                                {lang === "en" ? "Terms of Service" : "Conditions d'utilisation"}
                            </button>
                            {lang === "en" ? " and " : " et notre "}
                            <button type="button" onClick={() => setLegalPage("privacy")} style={{ background: "none", border: "none", color: "#7a6e5f", cursor: "pointer", fontSize: "11px", textDecoration: "underline", padding: 0 }}>
                                {lang === "en" ? "Privacy Policy" : "Politique de confidentialité"}
                            </button>.
                        </p>
                    )}
                </form>

                {mode === "login" && (
                    <div style={{ textAlign: "center", marginTop: "12px" }}>
                        <button
                            type="button"
                            style={LINK_STYLE}
                            onClick={() => { setMode("forgot"); setError(""); setSuccessMessage(""); }}
                        >
                            {lang === "en" ? "Forgot password?" : "Mot de passe oublié?"}
                        </button>
                    </div>
                )}

                <div style={TOGGLE_STYLE}>
                    {mode === "forgot" ? (
                        <>
                            <button type="button" style={LINK_STYLE} onClick={() => { setMode("login"); setError(""); setSuccessMessage(""); }}>
                                {lang === "en" ? "Back to sign in" : "Retour à la connexion"}
                            </button>
                        </>
                    ) : mode === "signup" ? (
                        <>
                            {lang === "en" ? "Already have an account?" : "Déjà un compte?"}{" "}
                            <button type="button" style={LINK_STYLE} onClick={() => { setMode("login"); setError(""); setSuccessMessage(""); }}>
                                {lang === "en" ? "Sign in" : "Se connecter"}
                            </button>
                        </>
                    ) : (
                        <>
                            {lang === "en" ? "No account yet?" : "Pas encore de compte?"}{" "}
                            <button type="button" style={LINK_STYLE} onClick={() => { setMode("signup"); setError(""); setSuccessMessage(""); }}>
                                {lang === "en" ? "Create an account" : "Créer un compte"}
                            </button>
                        </>
                    )}
                </div>
                <LegalFooterLinks lang={lang} onOpenPage={setLegalPage} />
            </div>
            <LegalModal page={legalPage} lang={lang} onClose={() => setLegalPage("")} />
        </div>
    );
}
