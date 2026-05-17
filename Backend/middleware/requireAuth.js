const axios = require("axios");

const SUPABASE_URL = process.env.SUPABASE_URL || "";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const REQUIRE_AUTH = String(process.env.REQUIRE_AUTH || "").toLowerCase() !== "false";

async function requireAuth(req, res, next) {
    // Local / offline mode — explicitly opt-out via REQUIRE_AUTH=false
    if (!REQUIRE_AUTH) {
        return next();
    }

    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
        console.warn("requireAuth: Supabase credentials not configured — skipping verification.");
        return next();
    }

    if (!token) {
        return res.status(401).json({ error: "Authentification requise." });
    }

    try {
        const { data } = await axios.get(`${SUPABASE_URL}/auth/v1/user`, {
            headers: {
                apikey: SUPABASE_SERVICE_ROLE_KEY,
                Authorization: `Bearer ${token}`
            },
            timeout: 5000
        });

        if (!data?.id) {
            return res.status(401).json({ error: "Token invalide." });
        }

        req.userId = data.id;
        req.userEmail = data.email || "";
        next();
    } catch (error) {
        const status = error.response?.status;

        if (status === 401 || status === 403) {
            return res.status(401).json({ error: "Session expirée. Reconnectez-vous." });
        }

        console.error("requireAuth error:", error.message);
        return res.status(500).json({ error: "Erreur de vérification d'identité." });
    }
}

module.exports = { requireAuth };
