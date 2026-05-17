import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import LoginScreen from "./components/LoginScreen.jsx";
import ResetPasswordScreen from "./components/ResetPasswordScreen.jsx";
import { AuthProvider, useAuth } from "./contexts/AuthContext.jsx";
import { supabase } from "./supabaseClient.js";
import { setAuthTokenProvider } from "./backendConnection.js";
import "../style.css";

if (supabase) {
    setAuthTokenProvider(async () => {
        const { data } = await supabase.auth.getSession();
        return data?.session?.access_token || null;
    });
}

const APP_STORAGE_PREFIX = "desiagn-";
const STORAGE_RESET_QUERY_KEYS = ["resetUi", "resetStorage", "recoverUi"];

function resetBrowserStateFromQuery() {
    if (typeof window === "undefined") {
        return;
    }

    const currentUrl = new URL(window.location.href);
    const shouldResetState = STORAGE_RESET_QUERY_KEYS.some((key) => currentUrl.searchParams.get(key) === "1");

    if (!shouldResetState) {
        return;
    }

    try {
        Object.keys(window.localStorage)
            .filter((key) => key.startsWith(APP_STORAGE_PREFIX))
            .forEach((key) => window.localStorage.removeItem(key));

        Object.keys(window.sessionStorage)
            .filter((key) => key.startsWith(APP_STORAGE_PREFIX))
            .forEach((key) => window.sessionStorage.removeItem(key));
    } catch {
        // Ignore storage reset failures so the app can still attempt a fresh render.
    }

    STORAGE_RESET_QUERY_KEYS.forEach((key) => currentUrl.searchParams.delete(key));
    window.history.replaceState({}, document.title, currentUrl.pathname + currentUrl.search + currentUrl.hash);
}

resetBrowserStateFromQuery();

class RootErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error, errorInfo) {
        console.error("Root render failed", error, errorInfo);
    }

    render() {
        if (!this.state.hasError) {
            return this.props.children;
        }

        const recoveryUrl = typeof window === "undefined"
            ? "/?resetUi=1"
            : `${window.location.origin}${window.location.pathname}?resetUi=1${window.location.hash}`;

        return (
            <main style={{
                minHeight: "100vh",
                display: "grid",
                placeItems: "center",
                padding: "32px",
                background: "linear-gradient(180deg, #f4ecdf 0%, #efe3d1 100%)",
                color: "#1f1710",
                fontFamily: '"Segoe UI", sans-serif'
            }}>
                <section style={{ maxWidth: "560px", textAlign: "center" }}>
                    <p style={{ margin: "0 0 12px", letterSpacing: "0.08em", textTransform: "uppercase", fontSize: "12px" }}>DesIAgn Studio</p>
                    <h1 style={{ margin: "0 0 16px", fontSize: "32px", lineHeight: 1.1 }}>Le chargement a échoué dans ce navigateur</h1>
                    <p style={{ margin: "0 0 20px", fontSize: "16px", lineHeight: 1.6 }}>
                        Un état local enregistré a probablement cassé le démarrage. Recharge la page ou lance une réinitialisation légère du stockage navigateur.
                    </p>
                    <div style={{ display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap" }}>
                        <a href={recoveryUrl} style={{ padding: "12px 18px", borderRadius: "999px", background: "#1f1710", color: "#f8f3ec", textDecoration: "none", fontWeight: 600 }}>
                            Réinitialiser et relancer
                        </a>
                        <a href={typeof window === "undefined" ? "/" : `${window.location.origin}${window.location.pathname}${window.location.hash}`} style={{ padding: "12px 18px", borderRadius: "999px", border: "1px solid rgba(31, 23, 16, 0.2)", color: "#1f1710", textDecoration: "none", fontWeight: 600 }}>
                            Recharger sans reset
                        </a>
                    </div>
                </section>
            </main>
        );
    }
}

function AuthGate() {
    const { user, loading, isRecovery, clearRecovery } = useAuth();

    if (!supabase) {
        return <App />;
    }

    // Local recovery bypass (May 2026): on the local development host, skip
    // the login gate so the rightful owner can retrieve their last saved
    // project without re-authenticating against Supabase.
    const isLocalHost = typeof window !== "undefined"
        && (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost");
    if (!user && isLocalHost) {
        return <App />;
    }

    if (loading) {
        return (
            <div style={{
                minHeight: "100vh",
                display: "grid",
                placeItems: "center",
                background: "linear-gradient(180deg, #f4ecdf 0%, #efe3d1 100%)",
                fontFamily: '"Segoe UI", sans-serif',
                color: "#7a6e5f"
            }}>
                Chargement… / Loading…
            </div>
        );
    }

    if (isRecovery && user) {
        return <ResetPasswordScreen onDone={clearRecovery} />;
    }

    if (!user) {
        return <LoginScreen />;
    }

    return <App />;
}

const rootElement = document.getElementById("root");

if (!rootElement) {
    throw new Error("Root element '#root' introuvable.");
}

const appRoot = globalThis.__desiagnReactRoot || ReactDOM.createRoot(rootElement);
globalThis.__desiagnReactRoot = appRoot;

appRoot.render(
    <React.StrictMode>
        <RootErrorBoundary>
            <AuthProvider>
                <AuthGate />
            </AuthProvider>
        </RootErrorBoundary>
    </React.StrictMode>
);