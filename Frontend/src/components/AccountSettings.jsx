import { memo, useCallback, useEffect, useState } from "react";

const PROVINCE_OPTIONS = [
    { value: "QC", labelFr: "Québec", labelEn: "Quebec" },
    { value: "ON", labelFr: "Ontario", labelEn: "Ontario" },
    { value: "BC", labelFr: "Colombie-Britannique", labelEn: "British Columbia" },
    { value: "AB", labelFr: "Alberta", labelEn: "Alberta" },
    { value: "NS", labelFr: "Nouvelle-Écosse", labelEn: "Nova Scotia" },
    { value: "NB", labelFr: "Nouveau-Brunswick", labelEn: "New Brunswick" },
    { value: "MB", labelFr: "Manitoba", labelEn: "Manitoba" },
    { value: "SK", labelFr: "Saskatchewan", labelEn: "Saskatchewan" },
    { value: "PE", labelFr: "Île-du-Prince-Édouard", labelEn: "Prince Edward Island" },
    { value: "NL", labelFr: "Terre-Neuve-et-Labrador", labelEn: "Newfoundland and Labrador" }
];

const RENO_OPTIONS = [
    { value: "cuisine", labelFr: "Cuisine", labelEn: "Kitchen" },
    { value: "salle-de-bain", labelFr: "Salle de bain", labelEn: "Bathroom" },
    { value: "sous-sol", labelFr: "Sous-sol", labelEn: "Basement" },
    { value: "salon-sejour", labelFr: "Salon / Séjour", labelEn: "Living room" },
    { value: "exterieur", labelFr: "Extérieur", labelEn: "Exterior" },
    { value: "complet", labelFr: "Rénovation complète", labelEn: "Full renovation" },
    { value: "autre", labelFr: "Autre", labelEn: "Other" }
];

const FIELD_STYLE = {
    width: "100%",
    padding: "8px 12px",
    marginBottom: "12px",
    border: "1px solid var(--input-border, #d4cbbf)",
    borderRadius: "8px",
    fontSize: "14px",
    color: "var(--text-primary, #1f1710)",
    background: "var(--input-bg, #faf7f2)",
    outline: "none",
    boxSizing: "border-box"
};

const LABEL_STYLE = {
    display: "block",
    marginBottom: "4px",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--text-secondary, #3a3127)"
};

const SECTION_STYLE = {
    marginBottom: "18px"
};

function AccountSettings({ language, authUser, requestProjectApi, onProfileChange, onClose }) {
    const en = language === "en";
    const [phone, setPhone] = useState("");
    const [province, setProvince] = useState("QC");
    const [city, setCity] = useState("");
    const [postalCode, setPostalCode] = useState("");
    const [renovationType, setRenovationType] = useState("");
    const [consentEstimate, setConsentEstimate] = useState(false);
    const [consentPromo, setConsentPromo] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    // Load profile on mount
    useEffect(() => {
        if (!requestProjectApi) return;
        (async () => {
            try {
                const { result } = await requestProjectApi("/api/auth/profile");
                setPhone(result.phone || "");
                setProvince(result.province || "QC");
                setCity(result.city || "");
                setPostalCode(result.postalCode || "");
                setRenovationType(result.renovationType || "");
                setConsentEstimate(Boolean(result.consentEstimate));
                setConsentPromo(Boolean(result.consentPromo));
            } catch {
                setError(en ? "Unable to load profile." : "Impossible de charger le profil.");
            } finally {
                setLoading(false);
            }
        })();
    }, [requestProjectApi]);

    const handleSave = useCallback(async () => {
        setError("");
        setMessage("");
        setSaving(true);
        try {
            await requestProjectApi("/api/auth/profile", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ phone, province, city, postalCode, renovationType, consentEstimate, consentPromo })
            });
            setMessage(en ? "Profile saved." : "Profil sauvegardé.");
            if (onProfileChange) onProfileChange({ province, city, postalCode, renovationType });
        } catch {
            setError(en ? "Unable to save." : "Impossible de sauvegarder.");
        } finally {
            setSaving(false);
        }
    }, [phone, province, city, postalCode, renovationType, consentEstimate, consentPromo, requestProjectApi, onProfileChange, en]);

    if (loading) {
        return (
            <div style={{ padding: "24px", textAlign: "center", color: "var(--text-muted, #9a8e7f)" }}>
                {en ? "Loading…" : "Chargement…"}
            </div>
        );
    }

    return (
        <div style={{ position: "fixed", inset: 0, zIndex: 9000, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(31,23,16,0.45)", backdropFilter: "blur(3px)" }}>
            <div style={{ width: "100%", maxWidth: "480px", maxHeight: "90vh", overflow: "auto", background: "var(--surface-card, #fff)", borderRadius: "16px", padding: "28px 24px", boxShadow: "0 8px 40px rgba(31,23,16,0.18)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                    <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "var(--text-primary, #1f1710)" }}>
                        {en ? "My Account" : "Mon compte"}
                    </h2>
                    <button onClick={onClose} type="button" style={{ background: "none", border: "none", fontSize: "20px", cursor: "pointer", color: "var(--text-muted, #9a8e7f)", padding: "4px 8px" }}>×</button>
                </div>

                {/* Email (read-only) */}
                <div style={SECTION_STYLE}>
                    <label style={LABEL_STYLE}>{en ? "Email" : "Courriel"}</label>
                    <input type="text" style={{ ...FIELD_STYLE, opacity: 0.6 }} value={authUser?.email || ""} readOnly />
                </div>

                {/* Location section */}
                <p style={{ margin: "0 0 12px", fontSize: "13px", fontWeight: 700, color: "var(--text-secondary, #3a3127)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                    {en ? "Location & estimates" : "Localisation & estimés"}
                </p>

                <div style={SECTION_STYLE}>
                    <label style={LABEL_STYLE}>{en ? "Province" : "Province"}</label>
                    <select style={{ ...FIELD_STYLE, cursor: "pointer" }} value={province} onChange={(e) => setProvince(e.target.value)}>
                        {PROVINCE_OPTIONS.map((p) => (
                            <option key={p.value} value={p.value}>{en ? p.labelEn : p.labelFr}</option>
                        ))}
                    </select>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                    <div style={SECTION_STYLE}>
                        <label style={LABEL_STYLE}>{en ? "City" : "Ville"}</label>
                        <input type="text" style={FIELD_STYLE} value={city} onChange={(e) => setCity(e.target.value)} placeholder="Montréal" />
                    </div>
                    <div style={SECTION_STYLE}>
                        <label style={LABEL_STYLE}>{en ? "Postal code" : "Code postal"}</label>
                        <input type="text" style={FIELD_STYLE} value={postalCode} onChange={(e) => setPostalCode(e.target.value.toUpperCase().slice(0, 7))} placeholder="H2X 1Y4" />
                    </div>
                </div>

                <div style={SECTION_STYLE}>
                    <label style={LABEL_STYLE}>{en ? "Phone" : "Téléphone"}</label>
                    <input type="tel" style={FIELD_STYLE} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="514-555-1234" />
                </div>

                <div style={SECTION_STYLE}>
                    <label style={LABEL_STYLE}>{en ? "Planned renovation type" : "Type de rénovation envisagée"}</label>
                    <select style={{ ...FIELD_STYLE, cursor: "pointer" }} value={renovationType} onChange={(e) => setRenovationType(e.target.value)}>
                        <option value="">{en ? "— Choose —" : "— Choisir —"}</option>
                        {RENO_OPTIONS.map((r) => (
                            <option key={r.value} value={r.value}>{en ? r.labelEn : r.labelFr}</option>
                        ))}
                    </select>
                </div>

                {/* Consent checkboxes */}
                <p style={{ margin: "0 0 10px", fontSize: "13px", fontWeight: 700, color: "var(--text-secondary, #3a3127)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                    {en ? "Communication preferences" : "Préférences de communication"}
                </p>

                <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "20px" }}>
                    <label style={{ display: "flex", alignItems: "flex-start", gap: "8px", fontSize: "13px", color: "var(--text-primary, #3a3127)", cursor: "pointer", lineHeight: 1.4 }}>
                        <input type="checkbox" checked={consentEstimate} onChange={(e) => setConsentEstimate(e.target.checked)} style={{ marginTop: "2px", accentColor: "#2d6a4f" }} />
                        {en ? "I'd like to be contacted for a free professional estimate" : "J'aimerais être contacté(e) pour une soumission professionnelle gratuite"}
                    </label>
                    <label style={{ display: "flex", alignItems: "flex-start", gap: "8px", fontSize: "13px", color: "var(--text-primary, #3a3127)", cursor: "pointer", lineHeight: 1.4 }}>
                        <input type="checkbox" checked={consentPromo} onChange={(e) => setConsentPromo(e.target.checked)} style={{ marginTop: "2px", accentColor: "#2d6a4f" }} />
                        {en ? "Send me promotions and renovation tips" : "Envoyez-moi des promotions et conseils de rénovation"}
                    </label>
                </div>

                {/* Actions */}
                {error && <p style={{ color: "#dc2626", fontSize: "13px", margin: "0 0 10px" }}>{error}</p>}
                {message && <p style={{ color: "#16a34a", fontSize: "13px", margin: "0 0 10px" }}>{message}</p>}

                <div style={{ display: "flex", gap: "10px" }}>
                    <button
                        onClick={handleSave}
                        disabled={saving}
                        type="button"
                        style={{
                            flex: 1, padding: "10px", borderRadius: "8px", border: "none",
                            background: "#2d6a4f", color: "#fff", fontSize: "14px", fontWeight: 600,
                            cursor: saving ? "wait" : "pointer", opacity: saving ? 0.6 : 1
                        }}
                    >
                        {saving ? (en ? "Saving…" : "Sauvegarde…") : (en ? "Save" : "Sauvegarder")}
                    </button>
                    <button
                        onClick={onClose}
                        type="button"
                        style={{
                            padding: "10px 18px", borderRadius: "8px",
                            border: "1px solid var(--input-border, #d4cbbf)",
                            background: "transparent", color: "var(--text-secondary, #3a3127)",
                            fontSize: "14px", cursor: "pointer"
                        }}
                    >
                        {en ? "Close" : "Fermer"}
                    </button>
                </div>

                <p style={{ marginTop: "16px", fontSize: "11px", color: "var(--text-muted, #9a8e7f)", lineHeight: 1.5 }}>
                    {en
                        ? "Your province and postal code help calibrate cost estimates to your local market (material pricing, labor rates, permits, and taxes)."
                        : "Votre province et code postal permettent de calibrer les estimés de coûts selon votre marché local (prix des matériaux, taux de main-d'œuvre, permis et taxes)."}
                </p>
            </div>
        </div>
    );
}

export default memo(AccountSettings);
