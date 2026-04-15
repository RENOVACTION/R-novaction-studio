import { describe, expect, it } from "vitest";

import {
    buildMerchantProductPreviewImageUrl,
    buildMerchantProductPreviewRequestUrl,
    normalizeMerchantProductPreview,
    resolveMerchantProductPreviewImage
} from "./merchantProductPreview.js";

describe("merchant product preview", () => {
    it("normalizes merchant preview payloads and deduplicates image candidates", () => {
        const preview = normalizeMerchantProductPreview({
            sourceUrl: " https://example.com/product ",
            productTitle: "  Quartz blanc  ",
            merchantName: "  Marchand Test ",
            imageSource: " https://cdn.example.com/a.jpg ",
            imageCandidates: ["https://cdn.example.com/a.jpg", " https://cdn.example.com/b.jpg "],
            priceCurrency: " cad ",
            packagePrice: "219",
            derivedPricePerSqFt: "12.5"
        });

        expect(preview).toMatchObject({
            sourceUrl: "https://example.com/product",
            productTitle: "Quartz blanc",
            merchantName: "Marchand Test",
            imageSource: "https://cdn.example.com/a.jpg",
            imageCandidates: ["https://cdn.example.com/a.jpg", "https://cdn.example.com/b.jpg"],
            priceCurrency: "CAD",
            packagePrice: 219,
            derivedPricePerSqFt: 12.5
        });
    });

    it("builds the preview request URL from the backend base URL and merchant page URL", () => {
        expect(buildMerchantProductPreviewRequestUrl("http://127.0.0.1:5004/", "https://merchant.example.com/product?id=1")).toBe(
            "http://127.0.0.1:5004/api/ai/product-reference-preview?url=https%3A%2F%2Fmerchant.example.com%2Fproduct%3Fid%3D1"
        );
    });

    it("builds a proxied image URL for remote merchant images", () => {
        const preview = normalizeMerchantProductPreview({
            imageSource: "https://cdn.example.com/product.jpg"
        });

        expect(resolveMerchantProductPreviewImage(preview)).toBe("https://cdn.example.com/product.jpg");
        expect(buildMerchantProductPreviewImageUrl(preview, "http://127.0.0.1:5004/")).toBe(
            "http://127.0.0.1:5004/api/ai/product-image-proxy?url=https%3A%2F%2Fcdn.example.com%2Fproduct.jpg"
        );
    });

    it("filters tracker pixels and keeps the first likely merchant image", () => {
        const preview = normalizeMerchantProductPreview({
            imageSource: "https://www.facebook.com/tr?id=123&ev=PageView",
            imageCandidates: [
                "https://www.facebook.com/tr?id=123&ev=PageView",
                "https://merchant.example.com/media/product-hero.webp",
                "https://merchant.example.com/favicon.ico"
            ]
        });

        expect(resolveMerchantProductPreviewImage(preview)).toBe("https://merchant.example.com/media/product-hero.webp");
    });

    it("keeps data URLs untouched for inline product previews", () => {
        const preview = normalizeMerchantProductPreview({
            imageSource: "data:image/png;base64,abc123"
        });

        expect(buildMerchantProductPreviewImageUrl(preview, "http://127.0.0.1:5004")).toBe("data:image/png;base64,abc123");
    });

    it("accepts alternate sourceImage fields when normalizing merchant previews", () => {
        const preview = normalizeMerchantProductPreview({
            sourceUrl: "https://merchant.example.com/product",
            sourceImage: "https://cdn.example.com/product-main.webp",
            sourceImageCandidates: ["https://cdn.example.com/product-main.webp", "https://cdn.example.com/product-alt.webp"]
        });

        expect(resolveMerchantProductPreviewImage(preview)).toBe("https://cdn.example.com/product-main.webp");
    });

    it("derives a Home Depot preview image when the preview payload has no image yet", () => {
        expect(buildMerchantProductPreviewImageUrl(
            null,
            "http://127.0.0.1:5004/",
            "https://www.homedepot.ca/product/hdg-6-ft-laminate-countertop-carrara-marble-with-abs-edge/1001581462"
        )).toBe(
            "https://images.homedepot.ca/productimages/p_1001581462.jpg"
        );
    });

    it("keeps direct Home Depot product images renderable without the backend proxy", () => {
        const preview = normalizeMerchantProductPreview({
            imageSource: "https://images.homedepot.ca/productimages/p_1001072423.jpg"
        });

        expect(buildMerchantProductPreviewImageUrl(preview, "http://127.0.0.1:5004/")).toBe(
            "https://images.homedepot.ca/productimages/p_1001072423.jpg"
        );
    });

    it("derives immediate direct-preview images for known countertop supplier pages", () => {
        expect(buildMerchantProductPreviewImageUrl(
            null,
            "http://127.0.0.1:5004/",
            "https://www.granitemirage.com/galerie"
        )).toBe(
            "https://static.wixstatic.com/media/7c6a9b_7baa55c38fec444dbc457bc78f8716ba.png/v1/fit/w_2500,h_1330,al_c/7c6a9b_7baa55c38fec444dbc457bc78f8716ba.png"
        );

        expect(buildMerchantProductPreviewImageUrl(
            null,
            "http://127.0.0.1:5004/",
            "https://www.wilsonart.com/quartz"
        )).toBe(
            "https://images.wilsonart.com/media/wysiwyg/pageUpdate-images/WA-In-Stock-Hero.jpg"
        );
    });
});