#!/usr/bin/env node
/* ────────────────────────────────────────────────────────────────
 * fetch-retail-prices.mjs — Met à jour Frontend/src/data/material-retail-prices-qc-2026.json
 *
 * Pour chaque item du catalogue, tente une recherche sur 5 enseignes :
 *   - Rona.ca
 *   - Home Depot Canada
 *   - BMR.co
 *   - Canac.ca
 *   - Patrick Morin
 *
 * Extrait les prix visibles (regex sur le HTML, premier prix CAD plausible)
 * et met à jour `retailers_typical` + `price.low/high` si la fourchette
 * observée déborde de la fourchette seedée de > 15 %.
 *
 * Limites connues :
 *   - Cloudflare/anti-bot peut bloquer plusieurs requêtes → on log SKIP.
 *   - Les pages JS-rendered (Rona, HD) peuvent ne pas exposer le prix dans
 *     le HTML initial → on log NO_PRICE.
 *   - On respecte un délai de 1.5 s entre requêtes par enseigne (politesse).
 *
 * Usage :
 *   node Backend/scripts/fetch-retail-prices.mjs                 # tout
 *   node Backend/scripts/fetch-retail-prices.mjs --limit 5       # n items
 *   node Backend/scripts/fetch-retail-prices.mjs --category plomberie
 *   node Backend/scripts/fetch-retail-prices.mjs --dry-run       # n'écrit rien
 * ─────────────────────────────────────────────────────────────── */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CATALOG_PATH = path.resolve(__dirname, "../../Frontend/src/data/material-retail-prices-qc-2026.json");

const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const DELAY_MS = 1500;
const TIMEOUT_MS = 15000;

const args = process.argv.slice(2);
const flag = (k) => {
    const i = args.indexOf(k);
    if (i < 0) return null;
    return args[i + 1] || true;
};
const LIMIT = Number(flag("--limit")) || Infinity;
const CATEGORY = flag("--category");
const DRY_RUN = args.includes("--dry-run");
const ONLY_RETAILER = flag("--retailer"); // rona|home_depot|bmr|canac|patrick_morin

const RETAILERS = {
    rona: {
        name: "Rona",
        searchUrl: (q) => `https://www.rona.ca/fr/recherche/${encodeURIComponent(q)}`,
        extract: extractFirstPriceCAD
    },
    home_depot: {
        name: "Home Depot Canada",
        searchUrl: (q) => `https://www.homedepot.ca/search?q=${encodeURIComponent(q)}`,
        extract: extractFirstPriceCAD
    },
    bmr: {
        name: "BMR",
        searchUrl: (q) => `https://www.bmr.co/fr/recherche?q=${encodeURIComponent(q)}`,
        extract: extractFirstPriceCAD
    },
    canac: {
        name: "Canac",
        searchUrl: (q) => `https://www.canac.ca/recherche?q=${encodeURIComponent(q)}`,
        extract: extractFirstPriceCAD
    },
    patrick_morin: {
        name: "Patrick Morin",
        searchUrl: (q) => `https://www.patrickmorin.com/recherche?q=${encodeURIComponent(q)}`,
        extract: extractFirstPriceCAD
    }
};

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

/* Extrait le premier prix CAD plausible (entre 1$ et 15000$) du HTML.
 * Patterns supportés :
 *   $1,299.99    1 299,99 $    "price": 1299.99    data-price="1299.99" */
function extractFirstPriceCAD(html) {
    if (!html || typeof html !== "string") return null;
    const candidates = [];
    const patterns = [
        /"price"\s*:\s*"?(\d{1,5}(?:[.,]\d{1,2})?)"?/g,
        /data-price(?:-amount)?=["'](\d{1,5}(?:[.,]\d{1,2})?)["']/g,
        /\$\s?(\d{1,3}(?:[, ]\d{3})*(?:[.,]\d{2})?)/g,
        /(\d{1,3}(?:[, ]\d{3})*(?:[.,]\d{2})?)\s?\$/g
    ];
    for (const re of patterns) {
        let m;
        while ((m = re.exec(html)) !== null) {
            const raw = String(m[1]).replace(/[,\s]/g, ".");
            const cleaned = raw.replace(/\.(?=\d{3}\b)/g, "").replace(/,/g, ".");
            const v = Number(cleaned);
            if (Number.isFinite(v) && v >= 1 && v <= 15000) candidates.push(v);
            if (candidates.length >= 8) break;
        }
        if (candidates.length >= 3) break;
    }
    if (!candidates.length) return null;
    candidates.sort((a, b) => a - b);
    return candidates[Math.floor(candidates.length / 2)];
}

async function fetchHtml(url) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
        const res = await fetch(url, {
            headers: {
                "User-Agent": USER_AGENT,
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "fr-CA,fr;q=0.9,en;q=0.8"
            },
            signal: ctrl.signal,
            redirect: "follow"
        });
        if (!res.ok) return { ok: false, status: res.status };
        const text = await res.text();
        return { ok: true, html: text };
    } catch (e) {
        return { ok: false, error: e.message };
    } finally {
        clearTimeout(t);
    }
}

async function probeRetailer(retailerKey, query) {
    const r = RETAILERS[retailerKey];
    const url = r.searchUrl(query);
    const res = await fetchHtml(url);
    if (!res.ok) return { status: "blocked", reason: res.error || `HTTP ${res.status}`, url };
    const price = r.extract(res.html);
    if (!Number.isFinite(price)) return { status: "no_price", url };
    return { status: "ok", price, url };
}

function applyFetched(item, results) {
    item.retailers_typical = item.retailers_typical || {};
    const observed = [];
    const seedLow = Number(item.price?.low) || 0;
    const seedHigh = Number(item.price?.high) || 0;
    /* Rejette les prix observés < 30 % du seed.low : c'est presque toujours
     * un prix latéral (accessoire, filtre, promo) capturé par erreur. */
    const minPlausible = seedLow > 50 ? seedLow * 0.30 : 1;
    const maxPlausible = seedHigh > 0 ? seedHigh * 3.5 : 15000;
    for (const [key, r] of Object.entries(results)) {
        if (r.status === "ok" && r.price >= minPlausible && r.price <= maxPlausible) {
            item.retailers_typical[key] = r.price;
            observed.push(r.price);
        } else if (r.status === "ok") {
            r.status = "rejected_outlier";
        }
    }
    if (observed.length >= 2) {
        observed.sort((a, b) => a - b);
        const obsLow = observed[0];
        const obsHigh = observed[observed.length - 1];
        const drift = (v, ref) => Math.abs(v - ref) / Math.max(ref, 1);
        if (drift(obsLow, item.price.low) > 0.15 || drift(obsHigh, item.price.high) > 0.15) {
            item.price.low = Math.min(item.price.low, Math.round(obsLow * 0.9));
            item.price.high = Math.max(item.price.high, Math.round(obsHigh * 1.1));
        }
    }
    item.last_fetched = new Date().toISOString().slice(0, 10);
}

async function main() {
    const raw = await fs.readFile(CATALOG_PATH, "utf8");
    const catalog = JSON.parse(raw);
    const items = (catalog.items || []).filter(it => !CATEGORY || it.category === CATEGORY).slice(0, LIMIT);

    console.log(`[fetch-retail-prices] ${items.length} items à interroger (${DRY_RUN ? "DRY RUN" : "écriture activée"})`);
    let okCount = 0, blockedCount = 0, noPriceCount = 0;

    for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const query = item.fetch_query || item.label_fr;
        const results = {};
        const retailerKeys = ONLY_RETAILER ? [ONLY_RETAILER] : Object.keys(RETAILERS);
        process.stdout.write(`[${i + 1}/${items.length}] ${item.label_fr.padEnd(50)} `);

        for (const rkey of retailerKeys) {
            results[rkey] = await probeRetailer(rkey, query);
            const r = results[rkey];
            if (r.status === "ok") { process.stdout.write(`${rkey}=${r.price}$ `); okCount++; }
            else if (r.status === "blocked") { process.stdout.write(`${rkey}=BLOCK `); blockedCount++; }
            else { process.stdout.write(`${rkey}=NOP `); noPriceCount++; }
            await sleep(DELAY_MS);
        }
        process.stdout.write("\n");
        applyFetched(item, results);
    }

    catalog.metadata = catalog.metadata || {};
    catalog.metadata.last_fetch_attempt = new Date().toISOString();

    if (!DRY_RUN) {
        await fs.writeFile(CATALOG_PATH, JSON.stringify(catalog, null, 2) + "\n", "utf8");
        console.log(`[fetch-retail-prices] Écrit : ${CATALOG_PATH}`);
    } else {
        console.log(`[fetch-retail-prices] DRY RUN — aucune écriture.`);
    }
    console.log(`Résultat : ${okCount} OK, ${blockedCount} bloqués, ${noPriceCount} sans prix.`);
}

main().catch(e => { console.error(e); process.exit(1); });
