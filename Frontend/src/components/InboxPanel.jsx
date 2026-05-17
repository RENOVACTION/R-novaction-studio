import { useState, useEffect, useCallback } from "react";

export default function InboxPanel({ isOpen, onClose, requestProjectApi, onOpenSharedProject, language }) {
    const [messages, setMessages] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");

    const fr = !language || language === "fr";

    const loadMessages = useCallback(async () => {
        if (!requestProjectApi) return;
        setIsLoading(true);
        setError("");
        try {
            const { result } = await requestProjectApi("/api/sharing/inbox");
            setMessages(Array.isArray(result?.messages) ? result.messages : []);
        } catch (err) {
            console.warn("Inbox load error:", err);
            // Gracefully show empty inbox if the table doesn't exist yet
            setMessages([]);
            setError("");
        } finally {
            setIsLoading(false);
        }
    }, [requestProjectApi]);

    useEffect(() => {
        if (isOpen) loadMessages();
    }, [isOpen, loadMessages]);

    async function handleMarkRead(messageId) {
        try {
            await requestProjectApi(`/api/sharing/inbox/${encodeURIComponent(messageId)}/read`, {
                method: "PATCH"
            });
            setMessages(prev => prev.map(m => m.id === messageId ? { ...m, is_read: true } : m));
        } catch (_) {}
    }

    async function handleMarkAllRead() {
        try {
            await requestProjectApi("/api/sharing/inbox/read-all", { method: "POST" });
            setMessages(prev => prev.map(m => ({ ...m, is_read: true })));
        } catch (_) {}
    }

    async function handleDelete(messageId) {
        try {
            await requestProjectApi(`/api/sharing/inbox/${encodeURIComponent(messageId)}`, {
                method: "DELETE"
            });
            setMessages(prev => prev.filter(m => m.id !== messageId));
        } catch (_) {}
    }

    async function handleOpenShare(msg) {
        if (!msg.is_read) await handleMarkRead(msg.id);
        if (msg.share_id && onOpenSharedProject) {
            onOpenSharedProject(msg.share_id);
        }
    }

    if (!isOpen) return null;

    const unreadCount = messages.filter(m => !m.is_read).length;

    return (
        <div className="inbox-panel-overlay" onClick={onClose}>
            <div className="inbox-panel" onClick={e => e.stopPropagation()}>
                <div className="inbox-panel-header">
                    <strong>
                        {fr ? "Boîte de réception" : "Inbox"}
                        {unreadCount > 0 && <span className="inbox-panel-badge">{unreadCount}</span>}
                    </strong>
                    <div className="inbox-panel-actions">
                        {unreadCount > 0 && (
                            <button className="inbox-panel-mark-all" onClick={handleMarkAllRead}>
                                {fr ? "Tout lire" : "Mark all read"}
                            </button>
                        )}
                        <button className="inbox-panel-close" onClick={onClose} aria-label="Fermer">✕</button>
                    </div>
                </div>

                <div className="inbox-panel-body">
                    {isLoading && (
                        <div className="inbox-panel-loading">
                            {fr ? "Chargement…" : "Loading…"}
                        </div>
                    )}

                    {!isLoading && error && (
                        <div className="inbox-panel-error">{error}</div>
                    )}

                    {!isLoading && !error && messages.length === 0 && (
                        <div className="inbox-panel-empty">
                            <span className="inbox-panel-empty-icon">📭</span>
                            <p>{fr ? "Aucun message pour l'instant." : "No messages yet."}</p>
                            <p className="inbox-panel-empty-hint">
                                {fr
                                    ? "Quand quelqu'un partagera un projet avec vous, il apparaîtra ici."
                                    : "When someone shares a project with you, it will appear here."
                                }
                            </p>
                        </div>
                    )}

                    {!isLoading && messages.map(msg => (
                        <div
                            key={msg.id}
                            className={`inbox-message-card ${msg.is_read ? "is-read" : "is-unread"}`}
                            onClick={() => handleOpenShare(msg)}
                        >
                            <div className="inbox-message-card-header">
                                <div className="inbox-message-card-sender">
                                    <span className="inbox-message-card-avatar">
                                        {(msg.sender_display_name || msg.sender_email || "?").charAt(0).toUpperCase()}
                                    </span>
                                    <span className="inbox-message-card-name">
                                        {msg.sender_display_name || msg.sender_email || (fr ? "Utilisateur" : "User")}
                                    </span>
                                    {!msg.is_read && <span className="inbox-message-card-dot" />}
                                </div>
                                <span className="inbox-message-card-time">
                                    {formatRelativeTime(msg.created_at, fr)}
                                </span>
                            </div>

                            <div className="inbox-message-card-body">
                                <strong className="inbox-message-card-title">{msg.title || (fr ? "Projet partagé" : "Shared project")}</strong>
                                {msg.body && <p className="inbox-message-card-text">{msg.body}</p>}
                            </div>

                            <div className="inbox-message-card-footer">
                                <span className="inbox-message-card-kind">
                                    {msg.kind === "project_share" ? (fr ? "📋 Projet partagé" : "📋 Shared project")
                                        : msg.kind === "proposal" ? (fr ? "💰 Proposition" : "💰 Proposal")
                                            : (fr ? "💬 Message" : "💬 Message")}
                                </span>
                                <button
                                    className="inbox-message-card-delete"
                                    onClick={e => { e.stopPropagation(); handleDelete(msg.id); }}
                                    aria-label={fr ? "Supprimer" : "Delete"}
                                >
                                    ✕
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

function formatRelativeTime(dateString, fr) {
    if (!dateString) return "";
    const now = Date.now();
    const then = new Date(dateString).getTime();
    const diffMinutes = Math.floor((now - then) / 60000);

    if (diffMinutes < 1) return fr ? "À l'instant" : "Just now";
    if (diffMinutes < 60) return fr ? `Il y a ${diffMinutes} min` : `${diffMinutes}m ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return fr ? `Il y a ${diffHours} h` : `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return fr ? `Il y a ${diffDays} j` : `${diffDays}d ago`;
    return new Date(dateString).toLocaleDateString(fr ? "fr-CA" : "en-CA");
}
