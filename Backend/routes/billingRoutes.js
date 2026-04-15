const express = require("express");
const { CREDIT_PACKS, createCheckoutSession, verifyAndFulfillSession } = require("../services/billingService");

const router = express.Router();

// GET /api/billing/packs — list available credit packs (public)
router.get("/packs", (req, res) => {
    const packs = CREDIT_PACKS.map(p => ({
        id: p.id,
        name: p.name,
        credits: p.credits,
        priceCents: p.priceCents,
        currency: p.currency,
        description: p.description
    }));
    res.json({ packs });
});

// POST /api/billing/create-checkout-session — create Stripe checkout (requires auth)
router.post("/create-checkout-session", async (req, res) => {
    const packId = typeof req.body?.packId === "string" ? req.body.packId.trim() : "";

    if (!packId) {
        return res.status(400).json({ error: "packId requis." });
    }

    try {
        const { sessionId, url } = await createCheckoutSession(req.userId, req.userEmail, packId);
        res.json({ sessionId, url });
    } catch (err) {
        console.error("Stripe checkout error:", err.message);
        const status = err.message.includes("inconnu") ? 400 : 500;
        res.status(status).json({ error: err.message });
    }
});

// POST /api/billing/verify-session — verify payment after redirect & grant credits
router.post("/verify-session", async (req, res) => {
    const sessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId.trim() : "";

    if (!sessionId) {
        return res.status(400).json({ error: "sessionId requis." });
    }

    try {
        const result = await verifyAndFulfillSession(sessionId, req.userId);
        res.json(result);
    } catch (err) {
        console.error("Verify session error:", err.message);
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
