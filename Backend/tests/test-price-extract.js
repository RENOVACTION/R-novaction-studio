// Quick test for extractFallbackVisiblePrice and price extraction flow
// Run with: node Backend/tests/test-price-extract.js

const path = require("path");

// We need to load IAService to test the function
// But extractFallbackVisiblePrice is not exported, so let's test the flow via fetchProductReferencePageMetadata

// Instead, let's test inline the regex logic
function stripHtmlToVisibleText(html) {
    return String(html || "")
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function extractFallbackVisiblePrice(html) {
    const visibleText = stripHtmlToVisibleText(String(html || "")).slice(0, 15000);
    if (!visibleText) return "";

    const pricePatterns = [
        /(?:prix|price|notre prix|votre prix|prix courant|prix r[eé]gulier|prix r[eé]duit|prix web)\s*[:.]?\s*(\d[\d\s,.]*\d)\s*\$/i,
        /\$\s*(\d[\d\s,.]*\d)/,
        /(\d[\d\s,.]*\d)\s*\$/
    ];

    for (const pattern of pricePatterns) {
        const match = visibleText.match(pattern);
        if (!match?.[1]) continue;
        const rawValue = match[1].replace(/\s/g, "").replace(",", ".");
        const numericValue = Number.parseFloat(rawValue);
        if (Number.isFinite(numericValue) && numericValue >= 1 && numericValue <= 100000) {
            return String(numericValue);
        }
    }
    return "";
}

// Test cases
const testCases = [
    { label: "Canac-style: 149,00 $", html: '<div class="price">149,00 $</div>', expected: "149" },
    { label: "Canac-style in span: Prix: 149,99 $", html: '<span class="product-price">Prix: 149,99 $</span>', expected: "149.99" },
    { label: "HomeDepot-style: $149.00", html: '<div>$149.00</div>', expected: "149" },
    { label: "With label: Prix courant 249,50 $", html: '<p>Prix courant 249,50 $</p>', expected: "249.5" },
    { label: "No price", html: '<div>Miroir pour salle de bain</div>', expected: "" },
    { label: "149 $ simple", html: '<div>149 $</div>', expected: "149" },
    { label: "Single digit price 9 $", html: '<div>9 $</div>', expected: "" },
    { label: "Meta tag price", html: '<meta property="product:price:amount" content="149.00"><div>stuff</div>', expected: "" },
];

let passed = 0;
let failed = 0;

for (const tc of testCases) {
    const result = extractFallbackVisiblePrice(tc.html);
    const ok = result === tc.expected;
    if (ok) {
        passed++;
        console.log(`  PASS: ${tc.label} => "${result}"`);
    } else {
        failed++;
        console.log(`  FAIL: ${tc.label} => "${result}" (expected "${tc.expected}")`);
    }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
