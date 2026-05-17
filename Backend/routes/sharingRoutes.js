const express = require("express");
const {
    createProjectShare,
    getSharesByUser,
    getSharesReceivedByUser,
    getShareByToken,
    updateShareStatus,
    claimPendingShares,
    getInboxMessages,
    getInboxUnreadCount,
    markInboxMessageRead,
    markAllInboxRead,
    deleteInboxMessage,
    getUserSubscriptionTier
} = require("../services/sharingService");

const router = express.Router();

// ─── Sharing ─────────────────────────────────────────────────

// POST /api/sharing/share — share a project version with someone
router.post("/share", async (req, res) => {
    try {
        const { recipientEmail, projectId, versionId, message } = req.body || {};

        if (!recipientEmail || !projectId || !versionId) {
            return res.status(400).json({ error: "recipientEmail, projectId, et versionId sont requis." });
        }

        // Basic email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(recipientEmail)) {
            return res.status(400).json({ error: "Adresse courriel invalide." });
        }

        const { share, token } = await createProjectShare({
            senderId: req.userId,
            senderEmail: req.userEmail,
            recipientEmail,
            projectId,
            versionId,
            message: message || ""
        });

        res.json({ share, token, shareUrl: `/shared/${token}` });
    } catch (err) {
        console.error("Share creation failed:", err.message);
        const status = err.status || 500;
        res.status(status).json({ error: err.message || "Erreur lors du partage." });
    }
});

// GET /api/sharing/sent — shares I sent
router.get("/sent", async (req, res) => {
    try {
        const shares = await getSharesByUser(req.userId);
        res.json({ shares });
    } catch (err) {
        console.error("Get sent shares failed:", err.message);
        res.status(500).json({ error: "Impossible de charger les partages envoyés." });
    }
});

// GET /api/sharing/received — shares sent to me
router.get("/received", async (req, res) => {
    try {
        const shares = await getSharesReceivedByUser(req.userId, req.userEmail);
        res.json({ shares });
    } catch (err) {
        console.error("Get received shares failed:", err.message);
        res.status(500).json({ error: "Impossible de charger les partages reçus." });
    }
});

// GET /api/sharing/by-token/:token — get share details by token (for share links)
router.get("/by-token/:token", async (req, res) => {
    try {
        const share = await getShareByToken(req.params.token);
        if (!share) {
            return res.status(404).json({ error: "Lien de partage introuvable ou expiré." });
        }
        res.json({ share });
    } catch (err) {
        console.error("Get share by token failed:", err.message);
        res.status(500).json({ error: "Erreur lors de la récupération du partage." });
    }
});

// PATCH /api/sharing/:shareId/status — update share status (viewed/accepted/declined)
router.patch("/:shareId/status", async (req, res) => {
    try {
        const { status } = req.body || {};
        const validStatuses = ["viewed", "accepted", "declined"];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({ error: `Statut invalide. Valeurs acceptées: ${validStatuses.join(", ")}` });
        }

        const updated = await updateShareStatus(req.params.shareId, status, req.userId);
        res.json({ share: updated });
    } catch (err) {
        console.error("Update share status failed:", err.message);
        res.status(500).json({ error: "Impossible de mettre à jour le statut." });
    }
});

// POST /api/sharing/claim — claim pending shares on login
router.post("/claim", async (req, res) => {
    try {
        const claimed = await claimPendingShares(req.userId, req.userEmail);
        res.json({ claimed });
    } catch (err) {
        console.error("Claim shares failed:", err.message);
        res.status(500).json({ error: "Erreur lors de la réclamation des partages." });
    }
});

// ─── Inbox ───────────────────────────────────────────────────

// GET /api/sharing/inbox — get my inbox messages
router.get("/inbox", async (req, res) => {
    try {
        const messages = await getInboxMessages(req.userId);
        res.json({ messages });
    } catch (err) {
        console.error("Get inbox failed:", err.message);
        res.status(500).json({ error: "Impossible de charger la boîte de réception." });
    }
});

// GET /api/sharing/inbox/unread-count — get unread count
router.get("/inbox/unread-count", async (req, res) => {
    try {
        const count = await getInboxUnreadCount(req.userId);
        res.json({ unreadCount: count });
    } catch (err) {
        console.error("Get unread count failed:", err.message);
        res.status(500).json({ error: "Erreur lors du comptage." });
    }
});

// PATCH /api/sharing/inbox/:messageId/read — mark as read
router.patch("/inbox/:messageId/read", async (req, res) => {
    try {
        await markInboxMessageRead(req.userId, req.params.messageId);
        res.json({ success: true });
    } catch (err) {
        console.error("Mark read failed:", err.message);
        res.status(500).json({ error: "Erreur lors du marquage." });
    }
});

// POST /api/sharing/inbox/read-all — mark all as read
router.post("/inbox/read-all", async (req, res) => {
    try {
        await markAllInboxRead(req.userId);
        res.json({ success: true });
    } catch (err) {
        console.error("Mark all read failed:", err.message);
        res.status(500).json({ error: "Erreur lors du marquage." });
    }
});

// DELETE /api/sharing/inbox/:messageId — delete message
router.delete("/inbox/:messageId", async (req, res) => {
    try {
        await deleteInboxMessage(req.userId, req.params.messageId);
        res.json({ success: true });
    } catch (err) {
        console.error("Delete inbox message failed:", err.message);
        res.status(500).json({ error: "Erreur de suppression." });
    }
});

// ─── Subscription tier ───────────────────────────────────────

// GET /api/sharing/subscription — get my subscription tier
router.get("/subscription", async (req, res) => {
    try {
        const tier = await getUserSubscriptionTier(req.userId);
        res.json({ tier });
    } catch (err) {
        console.error("Get subscription failed:", err.message);
        res.status(500).json({ error: "Erreur de récupération de l'abonnement." });
    }
});

module.exports = router;
