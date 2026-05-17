import { useState } from "react";

export default function ShareProjectModal({ isOpen, onClose, onShare, projectName, language }) {
    const [recipientEmail, setRecipientEmail] = useState("");
    const [message, setMessage] = useState("");
    const [isSending, setIsSending] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState("");

    if (!isOpen) return null;

    const fr = !language || language === "fr";

    async function handleSubmit(e) {
        e.preventDefault();
        setError("");
        setResult(null);

        const trimmedEmail = recipientEmail.trim().toLowerCase();
        if (!trimmedEmail) {
            setError(fr ? "Entrez une adresse courriel." : "Enter an email address.");
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(trimmedEmail)) {
            setError(fr ? "Adresse courriel invalide." : "Invalid email address.");
            return;
        }

        setIsSending(true);
        try {
            const res = await onShare(trimmedEmail, message.trim());
            setResult(res);
        } catch (err) {
            setError(err.message || (fr ? "Erreur lors du partage." : "Sharing failed."));
        } finally {
            setIsSending(false);
        }
    }

    function handleClose() {
        setRecipientEmail("");
        setMessage("");
        setResult(null);
        setError("");
        onClose();
    }

    function handleCopyLink() {
        if (result?.shareUrl) {
            const fullUrl = `${window.location.origin}${result.shareUrl}`;
            navigator.clipboard.writeText(fullUrl).catch(() => {});
        }
    }

    return (
        <div className="share-project-overlay" onClick={handleClose}>
            <div className="share-project-modal" onClick={e => e.stopPropagation()}>
                <div className="share-project-modal-header">
                    <strong>{fr ? "Partager le projet" : "Share project"}</strong>
                    <button className="share-project-modal-close" onClick={handleClose} aria-label="Fermer">✕</button>
                </div>

                {result ? (
                    <div className="share-project-modal-body">
                        <div className="share-project-success">
                            <span className="share-project-success-icon">✓</span>
                            <strong>{fr ? "Projet partagé!" : "Project shared!"}</strong>
                            <p>{fr
                                ? `Un lien a été créé pour ${result.share?.recipient_email || recipientEmail}. Si cette personne a déjà un compte, elle recevra une notification dans sa boîte de réception.`
                                : `A link was created for ${result.share?.recipient_email || recipientEmail}. If they have an account, they'll receive an inbox notification.`
                            }</p>
                        </div>
                        <div className="share-project-link-row">
                            <input
                                type="text"
                                readOnly
                                value={`${window.location.origin}${result.shareUrl}`}
                                className="share-project-link-input"
                                onClick={e => e.target.select()}
                            />
                            <button className="share-project-copy-btn" onClick={handleCopyLink}>
                                {fr ? "Copier" : "Copy"}
                            </button>
                        </div>
                        <p className="share-project-hint">
                            {fr
                                ? "Envoyez ce lien par courriel, texto ou messagerie pour partager votre projet."
                                : "Send this link by email, text or messaging to share your project."
                            }
                        </p>
                        <button className="share-project-done-btn" onClick={handleClose}>
                            {fr ? "Terminé" : "Done"}
                        </button>
                    </div>
                ) : (
                    <form className="share-project-modal-body" onSubmit={handleSubmit}>
                        <p className="share-project-description">
                            {fr
                                ? `Partagez « ${projectName} » avec un entrepreneur, un designer ou un proche. Ils recevront accès au plan, aux choix, au budget et au dossier.`
                                : `Share "${projectName}" with a contractor, designer or family member. They'll get access to the plan, choices, budget and dossier.`
                            }
                        </p>

                        <label className="share-project-label">
                            {fr ? "Courriel du destinataire" : "Recipient email"}
                            <input
                                type="email"
                                className="share-project-input"
                                placeholder={fr ? "entrepreneur@exemple.com" : "contractor@example.com"}
                                value={recipientEmail}
                                onChange={e => setRecipientEmail(e.target.value)}
                                autoFocus
                                required
                            />
                        </label>

                        <label className="share-project-label">
                            {fr ? "Message (optionnel)" : "Message (optional)"}
                            <textarea
                                className="share-project-textarea"
                                placeholder={fr
                                    ? "Ex: Bonjour, voici mon projet de rénovation cuisine. J'aimerais avoir votre soumission."
                                    : "Ex: Hello, here's my kitchen renovation project. I'd like a quote."
                                }
                                value={message}
                                onChange={e => setMessage(e.target.value)}
                                rows={3}
                                maxLength={500}
                            />
                        </label>

                        {error && <p className="share-project-error">{error}</p>}

                        <button
                            type="submit"
                            className="share-project-send-btn"
                            disabled={isSending}
                        >
                            {isSending
                                ? (fr ? "Envoi…" : "Sending…")
                                : (fr ? "Envoyer le partage" : "Send share")
                            }
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}
