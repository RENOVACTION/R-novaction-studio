const axios = require("axios");

const url = "https://www.rona.ca/fr/produit/style-selections-pharmacie-project-source-15-75-po-blanc-mi-21013-quincaillerie-quincaillerie-de-salle-de-bain-pharmacie-de-salle-de-bain-330828233";

(async () => {
    try {
        const r = await axios.get(url, {
            timeout: 15000,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
                Accept: "text/html,application/xhtml+xml"
            }
        });
        const h = r.data;
        console.log("Status:", r.status, "Len:", h.length);
        console.log("JSON-LD blocks:", (h.match(/application\/ld\+json/gi) || []).length);

        // OG image
        const ogMatch = h.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
            || h.match(/content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
        console.log("og:image:", ogMatch ? ogMatch[1].slice(0, 120) : "NOT FOUND");

        // Price meta
        const priceMatch = h.match(/property=["']product:price:amount["'][^>]+content=["']([^"']+)["']/i)
            || h.match(/content=["']([^"']+)["'][^>]+property=["']product:price:amount["']/i);
        console.log("product:price:amount:", priceMatch ? priceMatch[1] : "NOT FOUND");

        // JSON-LD
        const ldBlocks = h.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];
        for (const block of ldBlocks) {
            const content = block.match(/<script[^>]*>([\s\S]*?)<\/script>/i);
            if (content) {
                try {
                    const d = JSON.parse(content[1]);
                    const type = d["@type"];
                    console.log("LD type:", type);
                    if (type === "Product" || (Array.isArray(type) && type.includes("Product"))) {
                        console.log("  name:", String(d.name || "").slice(0, 80));
                        console.log("  offers:", JSON.stringify(d.offers).slice(0, 200));
                        console.log("  image:", JSON.stringify(d.image).slice(0, 200));
                    }
                } catch (e) {
                    console.log("LD parse error");
                }
            }
        }

        // Visible price
        const visible = h.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
        const priceInVisible = visible.match(/(\d[\d,.]*)\s*\$/);
        console.log("Visible price:", priceInVisible ? priceInVisible[0] : "NOT FOUND");
        console.log("Contains 149:", h.includes("149") ? "YES" : "NO");
    } catch (e) {
        console.log("Error:", e.response?.status || e.message);
    }
})();
