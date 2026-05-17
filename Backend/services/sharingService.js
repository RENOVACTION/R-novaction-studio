const crypto = require("crypto");
const axios = require("axios");

function getSupabaseRestBaseUrl() {
    return `${String(process.env.SUPABASE_URL || "").trim().replace(/\/$/, "")}/rest/v1`;
}

function supabaseApiKey() {
    return String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
}

async function supabaseRequest(method, tableName, { params, data, headers } = {}) {
    const apiKey = supabaseApiKey();
    return axios({
        method,
        url: `${getSupabaseRestBaseUrl()}/${tableName}`,
        params,
        data,
        headers: {
            apikey: apiKey,
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            ...headers
        },
        timeout: 20000
    });
}

async function upsertRow(tableName, row) {
    const response = await supabaseRequest("post", tableName, {
        data: row,
        headers: { Prefer: "resolution=merge-duplicates,return=representation" }
    });
    return Array.isArray(response.data) ? response.data[0] || null : response.data;
}

function generateShareToken() {
    return crypto.randomBytes(24).toString("base64url");
}

function generateId(prefix = "share") {
    return `${prefix}:${crypto.randomUUID()}`;
}

// ─── Share a project version with someone by email ───────────

async function createProjectShare({ senderId, senderEmail, recipientEmail, projectId, versionId, message }) {
    if (!senderId || !recipientEmail || !projectId || !versionId) {
        throw new Error("senderId, recipientEmail, projectId, and versionId are required.");
    }

    const normalizedRecipientEmail = String(recipientEmail).trim().toLowerCase();

    if (normalizedRecipientEmail === String(senderEmail).trim().toLowerCase()) {
        throw new Error("Vous ne pouvez pas partager un projet avec vous-même.");
    }

    const token = generateShareToken();
    const shareId = generateId("share");
    const now = new Date().toISOString();

    // Look up recipient user by email (may not exist yet)
    let recipientId = null;
    try {
        const lookupResponse = await supabaseRequest("get", "users", {
            params: { email: `eq.${normalizedRecipientEmail}`, select: "id" }
        });
        if (Array.isArray(lookupResponse.data) && lookupResponse.data.length > 0) {
            recipientId = lookupResponse.data[0].id;
        }
    } catch (_) {
        // recipient not found — will be matched on login
    }

    const share = await upsertRow("project_shares", {
        id: shareId,
        project_id: projectId,
        version_id: versionId,
        sender_id: senderId,
        sender_email: String(senderEmail || "").trim(),
        recipient_email: normalizedRecipientEmail,
        recipient_id: recipientId,
        token,
        message: String(message || "").trim().slice(0, 500),
        status: "pending",
        created_at: now,
        updated_at: now
    });

    // Create inbox message for recipient (if they have an account)
    if (recipientId) {
        await createInboxMessage({
            recipientId,
            senderId,
            senderEmail: String(senderEmail || "").trim(),
            kind: "project_share",
            title: "Nouveau projet partagé",
            body: message || "",
            shareId
        });
    }

    return { share, token };
}

// ─── Inbox messages ──────────────────────────────────────────

async function createInboxMessage({ recipientId, senderId, senderEmail, senderDisplayName, kind, title, body, shareId }) {
    const messageId = generateId("msg");
    const now = new Date().toISOString();

    return upsertRow("inbox_messages", {
        id: messageId,
        recipient_id: recipientId,
        sender_id: senderId,
        sender_email: senderEmail || "",
        sender_display_name: senderDisplayName || "",
        kind: kind || "project_share",
        title: title || "",
        body: String(body || "").slice(0, 2000),
        share_id: shareId || null,
        is_read: false,
        created_at: now
    });
}

async function getInboxMessages(userId) {
    const response = await supabaseRequest("get", "inbox_messages", {
        params: {
            recipient_id: `eq.${userId}`,
            select: "*",
            order: "created_at.desc",
            limit: 50
        }
    });
    return Array.isArray(response.data) ? response.data : [];
}

async function getInboxUnreadCount(userId) {
    const response = await supabaseRequest("get", "inbox_messages", {
        params: {
            recipient_id: `eq.${userId}`,
            is_read: "eq.false",
            select: "id"
        },
        headers: { Prefer: "count=exact" }
    });
    const count = parseInt(response.headers?.["content-range"]?.split("/")[1] || "0", 10);
    return isNaN(count) ? (Array.isArray(response.data) ? response.data.length : 0) : count;
}

async function markInboxMessageRead(userId, messageId) {
    return supabaseRequest("patch", "inbox_messages", {
        params: {
            id: `eq.${messageId}`,
            recipient_id: `eq.${userId}`
        },
        data: { is_read: true },
        headers: { Prefer: "return=representation" }
    });
}

async function markAllInboxRead(userId) {
    return supabaseRequest("patch", "inbox_messages", {
        params: {
            recipient_id: `eq.${userId}`,
            is_read: "eq.false"
        },
        data: { is_read: true }
    });
}

async function deleteInboxMessage(userId, messageId) {
    return supabaseRequest("delete", "inbox_messages", {
        params: {
            id: `eq.${messageId}`,
            recipient_id: `eq.${userId}`
        }
    });
}

// ─── Shares queries ──────────────────────────────────────────

async function getSharesByUser(userId) {
    const response = await supabaseRequest("get", "project_shares", {
        params: {
            sender_id: `eq.${userId}`,
            select: "*",
            order: "created_at.desc",
            limit: 50
        }
    });
    return Array.isArray(response.data) ? response.data : [];
}

async function getSharesReceivedByUser(userId, userEmail) {
    // Match by either recipient_id or recipient_email
    const byId = supabaseRequest("get", "project_shares", {
        params: {
            recipient_id: `eq.${userId}`,
            select: "*",
            order: "created_at.desc",
            limit: 50
        }
    });

    const byEmail = supabaseRequest("get", "project_shares", {
        params: {
            recipient_email: `eq.${String(userEmail).trim().toLowerCase()}`,
            select: "*",
            order: "created_at.desc",
            limit: 50
        }
    });

    const [byIdRes, byEmailRes] = await Promise.all([byId, byEmail]);
    const allShares = [...(byIdRes.data || []), ...(byEmailRes.data || [])];

    // Deduplicate by id
    const seen = new Set();
    return allShares.filter(s => {
        if (seen.has(s.id)) return false;
        seen.add(s.id);
        return true;
    }).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

async function getShareByToken(token) {
    const response = await supabaseRequest("get", "project_shares", {
        params: {
            token: `eq.${token}`,
            select: "*"
        }
    });
    return Array.isArray(response.data) && response.data.length > 0 ? response.data[0] : null;
}

async function updateShareStatus(shareId, status, recipientId) {
    const now = new Date().toISOString();
    const params = { id: `eq.${shareId}` };

    const updateData = { status, updated_at: now };
    if (recipientId) {
        updateData.recipient_id = recipientId;
    }

    const response = await supabaseRequest("patch", "project_shares", {
        params,
        data: updateData,
        headers: { Prefer: "return=representation" }
    });

    return Array.isArray(response.data) ? response.data[0] || null : response.data;
}

// ─── Claim pending shares on login ───────────────────────────
// When a user logs in, claim any shares sent to their email that don't have a recipient_id yet.

async function claimPendingShares(userId, userEmail) {
    const normalizedEmail = String(userEmail).trim().toLowerCase();

    try {
        const response = await supabaseRequest("get", "project_shares", {
            params: {
                recipient_email: `eq.${normalizedEmail}`,
                recipient_id: "is.null",
                select: "id"
            }
        });

        const unclaimedShares = Array.isArray(response.data) ? response.data : [];
        if (unclaimedShares.length === 0) return 0;

        // Update all unclaimed shares with the user's ID
        await supabaseRequest("patch", "project_shares", {
            params: {
                recipient_email: `eq.${normalizedEmail}`,
                recipient_id: "is.null"
            },
            data: { recipient_id: userId, updated_at: new Date().toISOString() }
        });

        // Create inbox messages for each newly claimed share
        for (const share of unclaimedShares) {
            const fullShare = await getShareByToken(share.token || "");
            if (fullShare) {
                await createInboxMessage({
                    recipientId: userId,
                    senderId: fullShare.sender_id,
                    senderEmail: fullShare.sender_email,
                    kind: "project_share",
                    title: "Nouveau projet partagé",
                    body: fullShare.message || "",
                    shareId: fullShare.id
                });
            }
        }

        return unclaimedShares.length;
    } catch (err) {
        console.error("claimPendingShares error:", err.message);
        return 0;
    }
}

// ─── Subscription check ─────────────────────────────────────

async function getUserSubscriptionTier(userId) {
    try {
        const response = await supabaseRequest("get", "users", {
            params: {
                id: `eq.${userId}`,
                select: "subscription_tier,subscription_expires_at"
            }
        });

        const user = Array.isArray(response.data) ? response.data[0] : null;
        if (!user) return "free";

        if (user.subscription_tier === "entrepreneur") {
            const expiresAt = user.subscription_expires_at ? new Date(user.subscription_expires_at) : null;
            if (expiresAt && expiresAt < new Date()) return "free";
            return "entrepreneur";
        }

        return user.subscription_tier || "free";
    } catch {
        return "free";
    }
}

async function requireEntrepreneurTier(userId) {
    const tier = await getUserSubscriptionTier(userId);
    if (tier !== "entrepreneur") {
        const err = new Error("Cette fonctionnalité requiert un abonnement entrepreneur.");
        err.status = 403;
        throw err;
    }
    return tier;
}

module.exports = {
    createProjectShare,
    createInboxMessage,
    getInboxMessages,
    getInboxUnreadCount,
    markInboxMessageRead,
    markAllInboxRead,
    deleteInboxMessage,
    getSharesByUser,
    getSharesReceivedByUser,
    getShareByToken,
    updateShareStatus,
    claimPendingShares,
    getUserSubscriptionTier,
    requireEntrepreneurTier
};
