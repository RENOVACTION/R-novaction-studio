/**
 * Lightweight browser fingerprint for signup abuse detection.
 * NOT meant to be a tracking fingerprint — just stable enough
 * to detect the same browser re-signing up within a short window.
 */

async function hashString(str) {
    const encoder = new TextEncoder();
    const data = encoder.encode(str);
    const buf = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function getBrowserFingerprint() {
    const signals = [];

    // Screen
    signals.push(`${screen.width}x${screen.height}x${screen.colorDepth}`);

    // Timezone
    signals.push(Intl.DateTimeFormat().resolvedOptions().timeZone || "");

    // Language
    signals.push(navigator.language || "");

    // Platform
    signals.push(navigator.platform || "");

    // Hardware concurrency
    signals.push(String(navigator.hardwareConcurrency || 0));

    // Canvas fingerprint
    try {
        const canvas = document.createElement("canvas");
        canvas.width = 200;
        canvas.height = 50;
        const ctx = canvas.getContext("2d");
        ctx.textBaseline = "top";
        ctx.font = "14px Arial";
        ctx.fillStyle = "#f60";
        ctx.fillRect(10, 1, 62, 20);
        ctx.fillStyle = "#069";
        ctx.fillText("RenovStudio", 2, 15);
        signals.push(canvas.toDataURL().slice(-50));
    } catch {
        signals.push("no-canvas");
    }

    // WebGL renderer
    try {
        const gl = document.createElement("canvas").getContext("webgl");
        const ext = gl?.getExtension("WEBGL_debug_renderer_info");
        signals.push(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "no-webgl");
    } catch {
        signals.push("no-webgl");
    }

    return hashString(signals.join("|"));
}
