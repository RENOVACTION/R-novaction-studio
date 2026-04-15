const test = require("node:test");
const assert = require("node:assert/strict");

const {
    __testables: {
        buildHtmlOnlyProductReferenceMetadata,
        buildKnownMerchantProductMetadataFallback,
        extractTilePackagePricingSignals
    }
} = require("../services/IAService");

test("buildHtmlOnlyProductReferenceMetadata keeps Bain Depot image URLs embedded outside of img attributes", () => {
    const metadata = buildHtmlOnlyProductReferenceMetadata(`
        <html>
            <head>
                <title>Toilette monopièce à chasse double et cuve allongée LUDO</title>
            </head>
            <body>
                <script>
                    window.__PRODUCT_GALLERY__ = ["/media/catalog/product/T/D/TD0151_WH_ecd3.jpg?auto=webp&format=pjpg&width=640&height=800&fit=cover"];
                </script>
            </body>
        </html>
    `, "https://www.baindepot.com/toilette-monopiece-chasse-double-et-cuve-allongee-ludo-t0151.html?pid=26074");

    assert.equal(metadata.productTitle, "Toilette monopièce à chasse double et cuve allongée LUDO");
    assert.match(metadata.imageSource, /baindepot\.com\/media\/catalog\/product\/T\/D\/TD0151_WH_ecd3\.jpg/i);
});

test("buildKnownMerchantProductMetadataFallback derives the primary Home Depot image from a product URL", () => {
    const metadata = buildKnownMerchantProductMetadataFallback(
        "https://www.homedepot.ca/product/hdg-6-ft-laminate-countertop-carrara-marble-with-abs-edge/1001581462"
    );

    assert.equal(metadata.productTitle, "Hdg 6 Ft Laminate Countertop Carrara Marble With Abs Edge");
    assert.equal(metadata.imageSource, "https://images.homedepot.ca/productimages/p_1001581462.jpg");
});

test("buildKnownMerchantProductMetadataFallback returns direct page previews for countertop suppliers", () => {
    const graniteMirageMetadata = buildKnownMerchantProductMetadataFallback(
        "https://www.granitemirage.com/galerie"
    );
    const wilsonartMetadata = buildKnownMerchantProductMetadataFallback(
        "https://www.wilsonart.com/quartz"
    );

    assert.equal(graniteMirageMetadata.productTitle, "Galerie Granite Mirage");
    assert.match(graniteMirageMetadata.imageSource, /static\.wixstatic\.com/i);
    assert.equal(wilsonartMetadata.productTitle, "Wilsonart Quartz");
    assert.equal(wilsonartMetadata.imageSource, "https://images.wilsonart.com/media/wysiwyg/pageUpdate-images/WA-In-Stock-Hero.jpg");
});

test("extractTilePackagePricingSignals prioritizes direct price-per-square-foot over box coverage", () => {
    const pricingSignals = extractTilePackagePricingSignals(
        "Tuile porcelaine mate 41 $/pi² • boîte de 16 pi² • idéale pour plancher et murs",
        "41",
        "CAD"
    );

    assert.equal(pricingSignals.packagePrice, 0);
    assert.equal(pricingSignals.coverageSqFtPerUnit, 16);
    assert.equal(pricingSignals.derivedPricePerSqFt, 41);
    assert.equal(pricingSignals.priceCurrency, "CAD");
    assert.match(pricingSignals.pricingSourceText, /41\s*\$\/pi²/i);
});

test("buildHtmlOnlyProductReferenceMetadata keeps direct tile unit pricing from merchant copy", () => {
    const metadata = buildHtmlOnlyProductReferenceMetadata(`
        <html>
            <head>
                <title>Tuile porcelaine grand format</title>
                <meta property="og:description" content="41 $/pi² • boîte de 16 pi² • porcelaine mate gris pierre">
            </head>
            <body>
                <p>41 $/pi² • boîte de 16 pi² • porcelaine mate gris pierre</p>
            </body>
        </html>
    `, "https://merchant.example.com/tiles/brighton-grey");

    assert.equal(metadata.packagePrice, 0);
    assert.equal(metadata.coverageSqFtPerUnit, 16);
    assert.equal(metadata.derivedPricePerSqFt, 41);
    assert.equal(metadata.priceCurrency, "CAD");
});