const axios = require("axios");
const sharp = require("sharp");
const { buildEstimateDecisionContext, getCatalogSummary, getEstimateIntelligenceCatalogs } = require("./estimateIntelligenceService");
const {
    areVisionFallbacksEnabled,
    getAnthropicVisionModelIdentifier,
    getAvailableVisionProviders,
    getGeminiVisionModelIdentifier,
    hasUsableApiCredential,
    getImageToImageModelIdentifier,
    getInpaintModelIdentifier,
    getInpaintReferenceRefinerModelIdentifiers,
    getInteriorDesignModelIdentifier,
    getModelIdentifier,
    getOpenAIVisionModelIdentifier,
    getPhotoDepthModelIdentifier,
    getPreferredVisionProvider,
    getProductReferenceAnalysisTimeoutMs,
    getReferenceImageFieldName,
    getReferenceStrengthFieldName,
    getRoomEditModelIdentifier,
    getVisionAnalysisModelIdentifier,
    getVisionModelIdentifier,
    getVisionProviderCandidates,
    getVisionProviderCandidatesForTask,
    getVisionRoutingSummary,
    normalizeVisionProvider
} = require("./aiConfigService");
const {
    AVAILABLE_MODEL_PROFILES,
    getDemoSafeModelProfile,
    getDefaultModelProfile,
    getGeneralFallbackModelIdentifiers,
    getGenerationModelSelection,
    getImageToImageFallbackModelIdentifiers,
    getInpaintFallbackModelIdentifiers,
    getInpaintModelSelection,
    getInpaintNoOpDifferenceThreshold,
    getInteriorFallbackModelIdentifiers,
    getRoomEditFallbackModelIdentifiers,
    getSensitiveInpaintFallbackModelIdentifiers
} = require("./aiModelPolicyService");
const { createVisionWorkflowService } = require("./visionWorkflowService");

const { buildPromptFromPayload } = require("./PromptBuilder");
const { createHttpError } = require("../utils/validateInput");
const {
    formatEstimateRoomKind,
    getDefaultTargetElementForRoomKind,
    getEstimateRoomFamily,
    isDryRoomKind,
    normalizeEstimateRoomKind
} = require("../utils/estimateRoomKind");
const {
    applyBusinessValidationLayer,
    buildJointComparisonPrompt,
    buildLegacyPhotoAnalysisText,
    buildMaterialBoardFromStructuredAnalysis,
    buildStructuredComparisonPrompt,
    buildStructuredPrecisionAuditPrompt,
    buildStructuredMaterialBoardPrompt,
    buildStructuredProductReferencePrompt,
    buildStructuredPhotoAnalysisPrompt,
    compareStructuredAnalyses,
    mergeStructuredVisionResults,
    normalizeRoomType,
    normalizeStructuredProductReferenceResult,
    normalizeStructuredVisionResult,
    parseJsonObjectFromText
} = require("./visionAnalysis");

const DEFAULT_REPLICATE_MIN_REQUEST_INTERVAL_MS = 250;
const DEFAULT_REPLICATE_MAX_429_RETRIES = 2;
const DEFAULT_REPLICATE_REQUEST_TIMEOUT_MS = 150000;
const FLUX_ASPECT_RATIOS = ["21:9", "16:9", "3:2", "4:3", "5:4", "1:1", "4:5", "3:4", "2:3", "9:16"];
const LITERAL_SURFACE_GUIDE_TARGETS = new Set(["dosseret", "tuiles murales", "shower wall", "vanity zone", "rangement", "murs", "fenetres", "fenêtres"]);

let replicatePredictionQueue = Promise.resolve();
let lastReplicatePredictionRequestAt = 0;

// ── Gemini concurrency gate: serialize requests to avoid 429 bursts ──
const GEMINI_MAX_CONCURRENT = 2;
let _geminiActiveCount = 0;
const _geminiWaitQueue = [];

function acquireGeminiSlot() {
    if (_geminiActiveCount < GEMINI_MAX_CONCURRENT) {
        _geminiActiveCount++;
        return Promise.resolve();
    }
    return new Promise((resolve) => _geminiWaitQueue.push(resolve));
}

function releaseGeminiSlot() {
    _geminiActiveCount--;
    if (_geminiWaitQueue.length > 0 && _geminiActiveCount < GEMINI_MAX_CONCURRENT) {
        _geminiActiveCount++;
        _geminiWaitQueue.shift()();
    }
}

function getInpaintReferenceImageFieldName(modelIdentifier = "") {
    const configuredFieldName = String(process.env.REPLICATE_INPAINT_REFERENCE_IMAGE_FIELD || "").trim();

    if (configuredFieldName) {
        return configuredFieldName;
    }

    if (isFluxKontextModel(modelIdentifier)) {
        return "input_image";
    }

    return "";
}

function getInpaintReferenceStrengthFieldName() {
    return String(process.env.REPLICATE_INPAINT_REFERENCE_STRENGTH_FIELD || getReferenceStrengthFieldName() || "").trim();
}

function attachOptionalInpaintReferenceImage(input, modelIdentifier, payload) {
    const referenceImageSource = resolveReplicateFileInput(payload?.referenceImage?.source);
    const referenceImageFieldName = getInpaintReferenceImageFieldName(modelIdentifier);

    if (!referenceImageSource || !referenceImageFieldName) {
        return {
            input,
            referenceImageApplied: false,
            referenceImageField: ""
        };
    }

    input[referenceImageFieldName] = referenceImageSource;

    const strengthFieldName = getInpaintReferenceStrengthFieldName();

    if (strengthFieldName) {
        input[strengthFieldName] = typeof payload.promptStrength === "number"
            ? clampNumber(payload.promptStrength, 0.01, 1, 0.7)
            : 0.65;
    }

    return {
        input,
        referenceImageApplied: true,
        referenceImageField: referenceImageFieldName
    };
}

function resolveReplicateFileInput(source) {
    if (typeof source !== "string") {
        return source;
    }

    const trimmedSource = source.trim();
    const dataUrlMatch = trimmedSource.match(/^data:([^;]+);base64,(.+)$/s);

    if (dataUrlMatch?.[2]) {
        return Buffer.from(dataUrlMatch[2], "base64");
    }

    return trimmedSource;
}

function extractMimeTypeFromImageSource(source) {
    if (typeof source !== "string") {
        return "";
    }

    const trimmedSource = source.trim();
    const dataUrlMatch = trimmedSource.match(/^data:([^;]+);base64,/i);

    return dataUrlMatch?.[1] ? dataUrlMatch[1].toLowerCase() : "";
}

function normalizeEditableOutputFormat(format = "", mimeType = "") {
    const normalizedFormat = String(format || "").trim().toLowerCase();
    const normalizedMimeType = String(mimeType || "").trim().toLowerCase();

    if (normalizedFormat === "jpg" || normalizedFormat === "jpeg") {
        return "jpeg";
    }

    if (["png", "webp"].includes(normalizedFormat)) {
        return normalizedFormat;
    }

    if (normalizedMimeType.includes("png")) {
        return "png";
    }

    if (normalizedMimeType.includes("webp")) {
        return "webp";
    }

    return "jpeg";
}

function getMimeTypeForEditableOutputFormat(format = "jpeg") {
    if (format === "png") {
        return "image/png";
    }

    if (format === "webp") {
        return "image/webp";
    }

    return "image/jpeg";
}

function resolveImageSourceCandidate(value) {
    if (!value) {
        return "";
    }

    if (Buffer.isBuffer(value)) {
        return value;
    }

    if (typeof value === "string") {
        return value.trim();
    }

    if (typeof value === "object" && !Array.isArray(value)) {
        if (Buffer.isBuffer(value.source)) {
            return value.source;
        }

        return String(value.source || value.dataUrl || value.url || "").trim();
    }

    return "";
}

async function normalizeEditedImageToSource(imageUrl, sourceImage) {
    const resolvedGeneratedSource = resolveImageSourceCandidate(imageUrl);
    const resolvedSourceImage = resolveImageSourceCandidate(sourceImage);
    const sourceMimeType = extractMimeTypeFromImageSource(resolvedSourceImage);

    if (!resolvedGeneratedSource || !resolvedSourceImage) {
        return {
            imageUrl: resolvedGeneratedSource || imageUrl,
            normalized: false,
            width: null,
            height: null,
            type: "",
            format: "",
            reason: "missing-image-source"
        };
    }

    const [generatedBuffer, sourceBuffer] = await Promise.all([
        resolveImageBuffer(resolvedGeneratedSource),
        resolveImageBuffer(resolvedSourceImage)
    ]);

    if (!generatedBuffer || !sourceBuffer) {
        return {
            imageUrl: resolvedGeneratedSource,
            normalized: false,
            width: null,
            height: null,
            type: "",
            format: "",
            reason: "buffer-resolution-failed"
        };
    }

    const normalizedSourceBuffer = await sharp(sourceBuffer, { failOn: "none" })
        .rotate()
        .toBuffer();
    const sourceMetadata = await sharp(normalizedSourceBuffer, { failOn: "none" }).metadata();
    const targetWidth = Number(sourceMetadata.width || 0);
    const targetHeight = Number(sourceMetadata.height || 0);

    if (!targetWidth || !targetHeight) {
        return {
            imageUrl: resolvedGeneratedSource,
            normalized: false,
            width: null,
            height: null,
            type: "",
            format: "",
            reason: "invalid-source-metadata"
        };
    }

    const targetFormat = normalizeEditableOutputFormat(sourceMetadata.format, sourceMimeType);
    const targetMimeType = getMimeTypeForEditableOutputFormat(targetFormat);

    // Fast path: if generated image already matches source dims and format, skip
    // the expensive resize+composite roundtrip (saves 2-5s on every edit).
    try {
        const generatedMetadata = await sharp(generatedBuffer, { failOn: "none" }).metadata();
        if (
            Number(generatedMetadata.width || 0) === targetWidth
            && Number(generatedMetadata.height || 0) === targetHeight
            && generatedMetadata.format === targetFormat
        ) {
            return {
                imageUrl: resolvedGeneratedSource,
                normalized: false,
                width: targetWidth,
                height: targetHeight,
                type: targetMimeType,
                format: targetFormat,
                reason: "dimensions-match"
            };
        }
    } catch {
        // fall through to full normalization
    }

    const containedGeneratedBuffer = await sharp(generatedBuffer, { failOn: "none" })
        .rotate()
        .resize(targetWidth, targetHeight, {
            fit: "contain",
            position: "centre",
            background: { r: 0, g: 0, b: 0, alpha: 0 }
        })
        .png()
        .toBuffer();
    let transform = sharp(normalizedSourceBuffer, { failOn: "none" })
        .composite([{ input: containedGeneratedBuffer }]);

    if (targetFormat === "png") {
        transform = transform.png();
    } else if (targetFormat === "webp") {
        transform = transform.webp({ quality: 90 });
    } else {
        transform = transform.jpeg({ quality: 90, mozjpeg: true });
    }

    const normalizedBuffer = await transform.toBuffer();

    return {
        imageUrl: `data:${targetMimeType};base64,${normalizedBuffer.toString("base64")}`,
        normalized: true,
        width: targetWidth,
        height: targetHeight,
        type: targetMimeType,
        format: targetFormat,
        reason: ""
    };
}

function isHttpUrl(value) {
    return /^https?:\/\//i.test(String(value || "").trim());
}

function normalizeTextureGuideTarget(value) {
    return String(value || "").trim().toLowerCase();
}

function supportsLiteralSurfaceGuide(payload) {
    return LITERAL_SURFACE_GUIDE_TARGETS.has(normalizeTextureGuideTarget(payload?.targetElement));
}

async function resolveImageBuffer(source) {
    if (!source) {
        return null;
    }

    if (Buffer.isBuffer(source)) {
        return source;
    }

    if (typeof source !== "string") {
        return null;
    }

    const trimmedSource = source.trim();
    const dataUrlMatch = trimmedSource.match(/^data:([^;]+);base64,(.+)$/s);

    if (dataUrlMatch?.[2]) {
        return Buffer.from(dataUrlMatch[2], "base64");
    }

    if (isHttpUrl(trimmedSource)) {
        const response = await axios.get(trimmedSource, {
            responseType: "arraybuffer",
            timeout: 20000,
            maxRedirects: 5
        });

        return Buffer.from(response.data);
    }

    return null;
}

async function downsampleConditioningImage(source, maxEdge = 1536) {
    if (!source || typeof source !== "string") {
        return source;
    }

    try {
        const buffer = await resolveImageBuffer(source);

        if (!buffer) {
            return source;
        }

        const metadata = await sharp(buffer, { failOn: "none" }).metadata();
        const longestEdge = Math.max(metadata.width || 0, metadata.height || 0);

        if (longestEdge <= maxEdge) {
            return source;
        }

        const resizedBuffer = await sharp(buffer, { failOn: "none" })
            .rotate()
            .resize(maxEdge, maxEdge, { fit: "inside", withoutEnlargement: true })
            .jpeg({ quality: 85, mozjpeg: true })
            .toBuffer();

        return `data:image/jpeg;base64,${resizedBuffer.toString("base64")}`;
    } catch {
        return source;
    }
}

async function analyzeMaskCoverage(maskBuffer, width, height) {
    const { data, info } = await sharp(maskBuffer)
        .resize(width, height, { fit: "fill" })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

    const rgbaBuffer = Buffer.alloc(width * height * 4);
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            const pixelIndex = (y * width + x) * info.channels;
            const rgbaIndex = (y * width + x) * 4;
            const alphaFromChannel = info.channels >= 4 ? data[pixelIndex + 3] : 0;
            const luminance = Math.round(((data[pixelIndex] || 0) + (data[pixelIndex + 1] || 0) + (data[pixelIndex + 2] || 0)) / 3);
            const coverage = Math.max(alphaFromChannel, luminance);
            const visible = coverage >= 24 ? 255 : 0;

            rgbaBuffer[rgbaIndex] = 255;
            rgbaBuffer[rgbaIndex + 1] = 255;
            rgbaBuffer[rgbaIndex + 2] = 255;
            rgbaBuffer[rgbaIndex + 3] = visible;

            if (!visible) {
                continue;
            }

            if (x < minX) {
                minX = x;
            }

            if (y < minY) {
                minY = y;
            }

            if (x > maxX) {
                maxX = x;
            }

            if (y > maxY) {
                maxY = y;
            }
        }
    }

    if (maxX < minX || maxY < minY) {
        return {
            maskPngBuffer: await sharp(rgbaBuffer, { raw: { width, height, channels: 4 } }).png().toBuffer(),
            boundingBox: null
        };
    }

    return {
        maskPngBuffer: await sharp(rgbaBuffer, { raw: { width, height, channels: 4 } }).png().toBuffer(),
        boundingBox: {
            left: minX,
            top: minY,
            width: Math.max(1, maxX - minX + 1),
            height: Math.max(1, maxY - minY + 1)
        }
    };
}

async function buildLiteralSurfaceGuideBuffer({ imageSource, maskSource, referenceImageSource }) {
    const [baseImageBuffer, maskBuffer, referenceImageBuffer] = await Promise.all([
        resolveImageBuffer(imageSource),
        resolveImageBuffer(maskSource),
        resolveImageBuffer(referenceImageSource)
    ]);

    if (!baseImageBuffer || !maskBuffer || !referenceImageBuffer) {
        return null;
    }

    const baseMetadata = await sharp(baseImageBuffer).metadata();
    const baseWidth = Number(baseMetadata.width || 0);
    const baseHeight = Number(baseMetadata.height || 0);

    if (!baseWidth || !baseHeight) {
        return null;
    }

    const { maskPngBuffer, boundingBox } = await analyzeMaskCoverage(maskBuffer, baseWidth, baseHeight);

    if (!boundingBox) {
        return null;
    }

    const referenceMetadata = await sharp(referenceImageBuffer).metadata();
    const referenceWidth = Math.max(1, Number(referenceMetadata.width || 1));
    const referenceHeight = Math.max(1, Number(referenceMetadata.height || 1));
    const shouldTile = referenceWidth < boundingBox.width * 0.8 || referenceHeight < boundingBox.height * 0.8;
    let mappedSurfaceBuffer;

    if (shouldTile) {
        const tileWidth = Math.max(48, Math.min(referenceWidth, boundingBox.width));
        const tileHeight = Math.max(48, Math.min(referenceHeight, boundingBox.height));
        const tileBuffer = await sharp(referenceImageBuffer)
            .resize(tileWidth, tileHeight, { fit: "cover", position: "centre" })
            .png()
            .toBuffer();

        mappedSurfaceBuffer = await sharp({
            create: {
                width: boundingBox.width,
                height: boundingBox.height,
                channels: 4,
                background: { r: 0, g: 0, b: 0, alpha: 0 }
            }
        })
            .composite([{ input: tileBuffer, tile: true, blend: "over" }])
            .png()
            .toBuffer();
    } else {
        mappedSurfaceBuffer = await sharp(referenceImageBuffer)
            .resize(boundingBox.width, boundingBox.height, { fit: "cover", position: "centre" })
            .png()
            .toBuffer();
    }

    const positionedSurfaceBuffer = await sharp({
        create: {
            width: baseWidth,
            height: baseHeight,
            channels: 4,
            background: { r: 0, g: 0, b: 0, alpha: 0 }
        }
    })
        .composite([{ input: mappedSurfaceBuffer, left: boundingBox.left, top: boundingBox.top, blend: "over" }])
        .composite([{ input: maskPngBuffer, blend: "dest-in" }])
        .png()
        .toBuffer();

    return sharp(baseImageBuffer)
        .composite([{ input: positionedSurfaceBuffer, blend: "over" }])
        .png()
        .toBuffer();
}

function escapeRegExp(value) {
    return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function decodeHtmlEntities(value) {
    return String(value || "")
        .replace(/&amp;/gi, "&")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/&apos;/gi, "'")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .trim();
}

function isPrivateIpv4Host(hostname) {
    const match = String(hostname || "").trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);

    if (!match) {
        return false;
    }

    const octets = match.slice(1).map((value) => Number(value));

    if (octets.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) {
        return true;
    }

    return octets[0] === 10
        || octets[0] === 127
        || octets[0] === 0
        || (octets[0] === 192 && octets[1] === 168)
        || (octets[0] === 169 && octets[1] === 254)
        || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31);
}

function validateExternalProductUrl(value) {
    let parsedUrl;

    try {
        parsedUrl = new URL(String(value || "").trim());
    } catch {
        throw createHttpError(400, "L'URL produit doit etre une URL http(s) valide.");
    }

    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        throw createHttpError(400, "L'URL produit doit utiliser http ou https.");
    }

    const hostname = parsedUrl.hostname.toLowerCase();

    if (!hostname || hostname === "localhost" || hostname === "0.0.0.0" || hostname === "::1" || hostname.endsWith(".local") || isPrivateIpv4Host(hostname)) {
        throw createHttpError(400, "Les URL locales ou privees ne sont pas autorisees pour l'analyse produit.");
    }

    return parsedUrl.toString();
}

async function fetchExternalProductImageAsset(sourceUrl) {
    const safeUrl = validateExternalProductUrl(sourceUrl);
    const parsedUrl = new URL(safeUrl);
    const browserHeaders = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
        "Accept-Language": "fr-CA,fr;q=0.9,en;q=0.8",
        "Sec-Fetch-Dest": "image",
        "Sec-Fetch-Mode": "no-cors",
        "Sec-Fetch-Site": "cross-site"
    };
    const merchantOrigin = resolveMerchantImageRequestOrigin(parsedUrl);
    const requestProfiles = [
        {
            headers: browserHeaders
        },
        ...(merchantOrigin ? [{
            headers: {
                ...browserHeaders,
                Origin: merchantOrigin,
                Referer: `${merchantOrigin}/`,
                "Sec-Fetch-Site": "same-site"
            }
        }] : []),
        {
            headers: {
                ...browserHeaders,
                Origin: `${parsedUrl.protocol}//${parsedUrl.host}`,
                Referer: `${parsedUrl.protocol}//${parsedUrl.host}/`,
                "Sec-Fetch-Site": "same-origin"
            }
        }
    ];
    let response = null;
    let lastError = null;

    for (const profile of requestProfiles) {
        try {
            response = await axios.get(safeUrl, {
                responseType: "arraybuffer",
                timeout: 30000,
                maxRedirects: 5,
                headers: profile.headers
            });
            break;
        } catch (error) {
            lastError = error;
        }
    }

    if (!response) {
        const statusCode = Number(lastError?.response?.status || 0);

        if (statusCode === 404) {
            throw createHttpError(404, "L'image produit demandée est introuvable.");
        }

        if (statusCode === 403) {
            throw createHttpError(400, "Le marchand bloque encore cette image produit même via le proxy serveur.");
        }

        throw createHttpError(400, "Impossible de récupérer l'image produit demandée.");
    }

    const mediaType = String(response.headers?.["content-type"] || "image/jpeg").toLowerCase();

    if (!mediaType.startsWith("image/")) {
        throw createHttpError(400, "La ressource demandée n'est pas une image produit valide.");
    }

    const sourceBuffer = Buffer.from(response.data);

    if (mediaType === "image/svg+xml") {
        return {
            mediaType,
            buffer: sourceBuffer
        };
    }

    try {
        const normalizedBuffer = await sharp(sourceBuffer, { failOn: "none" })
            .rotate()
            .png()
            .toBuffer();

        return {
            mediaType: "image/png",
            buffer: normalizedBuffer
        };
    } catch {
        return {
            mediaType,
            buffer: sourceBuffer
        };
    }
}

function resolveMerchantImageRequestOrigin(parsedUrl) {
    const hostname = String(parsedUrl?.hostname || "").toLowerCase();

    if (!hostname) {
        return "";
    }

    if (hostname.includes("homedepot.ca")) {
        return "https://www.homedepot.ca";
    }

    if (hostname.includes("ikea.com")) {
        return "https://www.ikea.com/ca/fr";
    }

    if (hostname.includes("rona.ca")) {
        return "https://www.rona.ca";
    }

    if (hostname.includes("renodepot.com")) {
        return "https://www.renodepot.com";
    }

    if (hostname.includes("canac.ca")) {
        return "https://www.canac.ca";
    }

    if (hostname.includes("wayfair.ca")) {
        return "https://www.wayfair.ca";
    }

    if (hostname.includes("amazon.ca")) {
        return "https://www.amazon.ca";
    }

    if (hostname.includes("costco.ca")) {
        return "https://www.costco.ca";
    }

    const strippedHostname = hostname.replace(/^(images?|img|cdn)\./i, "");

    if (strippedHostname && strippedHostname !== hostname) {
        return `https://${strippedHostname}`;
    }

    return `${parsedUrl.protocol}//${parsedUrl.host}`;
}

function extractMetaTagValue(html, keyNames = []) {
    const sourceHtml = String(html || "");

    for (const keyName of keyNames) {
        const escapedKeyName = escapeRegExp(keyName);
        const patterns = [
            new RegExp(`<meta[^>]+(?:property|name)=["']${escapedKeyName}["'][^>]+content=["']([^"']+)["'][^>]*>`, "i"),
            new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escapedKeyName}["'][^>]*>`, "i")
        ];

        for (const pattern of patterns) {
            const match = sourceHtml.match(pattern);

            if (match?.[1]) {
                return decodeHtmlEntities(match[1]);
            }
        }
    }

    return "";
}

function extractAllMetaTagValues(html, keyNames = []) {
    const sourceHtml = String(html || "");
    const values = [];

    for (const keyName of keyNames) {
        const escapedKeyName = escapeRegExp(keyName);
        const patterns = [
            new RegExp(`<meta[^>]+(?:property|name)=["']${escapedKeyName}["'][^>]+content=["']([^"']+)["'][^>]*>`, "gi"),
            new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escapedKeyName}["'][^>]*>`, "gi")
        ];

        for (const pattern of patterns) {
            let match = pattern.exec(sourceHtml);

            while (match) {
                const decodedValue = decodeHtmlEntities(match[1]);

                if (decodedValue && !values.includes(decodedValue)) {
                    values.push(decodedValue);
                }

                match = pattern.exec(sourceHtml);
            }
        }
    }

    return values;
}

function extractLinkImageCandidates(html) {
    const sourceHtml = String(html || "");
    const values = [];
    const linkPattern = /<link[^>]+rel=["'][^"']*image_src[^"']*["'][^>]+href=["']([^"']+)["'][^>]*>/gi;
    let match;

    while ((match = linkPattern.exec(sourceHtml)) !== null) {
        if (match[1]) {
            values.push(decodeHtmlEntities(match[1]));
        }
    }

    return values;
}

function extractImgTagCandidates(html) {
    const sourceHtml = String(html || "");
    const imageCandidates = [];
    const imgTagPattern = /<img\b[^>]*>/gi;
    let match;

    while ((match = imgTagPattern.exec(sourceHtml)) !== null) {
        const tag = match[0] || "";
        const attributes = ["src", "data-src", "data-original", "data-lazy-src", "data-image"];

        for (const attributeName of attributes) {
            const attributeMatch = tag.match(new RegExp(`${attributeName}=["']([^"']+)["']`, "i"));

            if (attributeMatch?.[1]) {
                imageCandidates.push(decodeHtmlEntities(attributeMatch[1]));
            }
        }

        const srcSetMatch = tag.match(/srcset=["']([^"']+)["']/i);

        if (srcSetMatch?.[1]) {
            const firstSrcSetEntry = srcSetMatch[1]
                .split(",")
                .map((entry) => entry.trim().split(/\s+/)[0])
                .find(Boolean);

            if (firstSrcSetEntry) {
                imageCandidates.push(decodeHtmlEntities(firstSrcSetEntry));
            }
        }
    }

    return imageCandidates;
}

function extractRawImageUrlCandidates(html) {
    const sourceHtml = String(html || "");
    const imageCandidates = [];
    const imageExtPattern = /\.(?:avif|bmp|gif|jpe?g|png|svg|webp)(?:[?#][^\s"'<>]*)?/gi;
    let extMatch;

    while ((extMatch = imageExtPattern.exec(sourceHtml)) !== null) {
        const endPos = extMatch.index + extMatch[0].length;
        const startSearch = Math.max(0, extMatch.index - 600);
        const prefix = sourceHtml.slice(startSearch, extMatch.index);

        const absMatch = prefix.match(/https?:\/\/[^\s"'<>]+$/);
        if (absMatch) {
            imageCandidates.push(decodeHtmlEntities(absMatch[0] + extMatch[0]));
            continue;
        }

        const relMatch = prefix.match(/\/[^\s"'<>]+$/);
        if (relMatch) {
            imageCandidates.push(decodeHtmlEntities(relMatch[0] + extMatch[0]));
        }
    }

    return imageCandidates;
}

function collectHtmlImageCandidates(html, resolvedPageUrl = "") {
    const candidates = [
        ...extractAllMetaTagValues(html, ["og:image", "twitter:image", "twitter:image:src", "og:image:url"]),
        ...extractLinkImageCandidates(html),
        ...extractImgTagCandidates(html),
        ...extractRawImageUrlCandidates(html)
    ]
        .map((value) => resolveAbsoluteUrl(value, resolvedPageUrl))
        .filter((value) => {
            const normalizedValue = String(value || "").toLowerCase();

            if (!normalizedValue || normalizedValue.startsWith("data:")) {
                return false;
            }

            return !/(sprite|icon|logo|avatar|placeholder|blank\.gif|spacer\.gif|loader|facebook\.com\/tr|doubleclick|google-analytics|googletagmanager|analytics|tracking|beacon|collect|pixel\.gif)/i.test(normalizedValue);
        });

    return Array.from(new Set(candidates));
}

function isLikelyRenderableProductImageCandidate(value = "") {
    const normalizedValue = String(value || "").trim().toLowerCase();

    if (!normalizedValue || normalizedValue.startsWith("data:")) {
        return false;
    }

    if (/(facebook\.com\/tr|doubleclick|google-analytics|googletagmanager|analytics|tracking|beacon|collect|pixel\.gif|spacer\.gif|blank\.gif|loader|favicon|avatar|icon)/i.test(normalizedValue)) {
        return false;
    }

    return /\.(avif|bmp|gif|jpe?g|png|svg|webp)(?:[?#].*)?$/i.test(normalizedValue)
        || /(image|images|media|product|products|catalog|gallery|photo|photos|uploads|cdn)/i.test(normalizedValue);
}

function prioritizeProductImageCandidates(candidates = []) {
    const uniqueCandidates = Array.from(new Set((Array.isArray(candidates) ? candidates : [candidates])
        .map((candidate) => String(candidate || "").trim())
        .filter(Boolean)));
    const prioritizedCandidates = uniqueCandidates.filter((candidate) => isLikelyRenderableProductImageCandidate(candidate));

    if (prioritizedCandidates.length > 0) {
        return prioritizedCandidates;
    }

    return uniqueCandidates.filter((candidate) => !/(facebook\.com\/tr|doubleclick|google-analytics|googletagmanager|analytics|tracking|beacon|collect|pixel\.gif|spacer\.gif|blank\.gif|loader|favicon)/i.test(candidate));
}

function extractTitleTag(html) {
    const match = String(html || "").match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    return match?.[1] ? decodeHtmlEntities(match[1].replace(/\s+/g, " ")) : "";
}

function normalizeJsonLdImageValue(value) {
    if (typeof value === "string" && value.trim()) {
        return value.trim();
    }

    if (Array.isArray(value)) {
        for (const entry of value) {
            const normalizedEntry = normalizeJsonLdImageValue(entry);

            if (normalizedEntry) {
                return normalizedEntry;
            }
        }

        return "";
    }

    if (value && typeof value === "object") {
        return String(value.url || value.contentUrl || "").trim();
    }

    return "";
}

function extractJsonLdBlocks(html) {
    const blocks = [];
    const sourceHtml = String(html || "");
    const openTag = /(<script[^>]*type=["']application\/ld\+json["'][^>]*>)/gi;
    let openMatch;

    while ((openMatch = openTag.exec(sourceHtml)) !== null) {
        const contentStart = openMatch.index + openMatch[0].length;
        const closeIndex = sourceHtml.indexOf("</script>", contentStart);
        if (closeIndex === -1) continue;
        const rawBlock = sourceHtml.slice(contentStart, closeIndex).trim();

        if (rawBlock) {
            try {
                const parsedBlock = JSON.parse(rawBlock);

                if (Array.isArray(parsedBlock)) {
                    blocks.push(...parsedBlock);
                } else {
                    blocks.push(parsedBlock);
                }
            } catch {
                // Ignore malformed JSON-LD blocks.
            }
        }
    }

    return blocks;
}

function resolveAbsoluteUrl(urlValue, pageUrl) {
    if (!urlValue) {
        return "";
    }

    try {
        return new URL(String(urlValue).trim(), pageUrl).toString();
    } catch {
        return "";
    }
}

function deriveMerchantNameFromUrl(urlValue) {
    try {
        const hostname = new URL(urlValue).hostname.replace(/^www\./i, "");
        const parts = hostname.split(".").filter(Boolean);
        const merchantToken = parts.length >= 2 ? parts[parts.length - 2] : hostname;

        return merchantToken
            .split(/[-_]/)
            .filter(Boolean)
            .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
            .join(" ");
    } catch {
        return "";
    }
}

function deriveProductTitleFromUrl(urlValue) {
    try {
        const pathname = new URL(urlValue).pathname || "";
        const segments = pathname.split("/").filter(Boolean);
        const lastSegment = decodeURIComponent(segments[segments.length - 1] || "");
        const fallbackSegment = decodeURIComponent(segments[segments.length - 2] || "");
        const candidateSegment = /^\d{4,}$/.test(lastSegment.trim()) && fallbackSegment
            ? fallbackSegment
            : lastSegment;
        const cleanedSegment = candidateSegment
            .replace(/\.[a-z0-9]{2,8}$/i, "")
            .replace(/[-_]+/g, " ")
            .replace(/\s+/g, " ")
            .trim();

        return cleanedSegment
            .split(" ")
            .filter(Boolean)
            .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
            .join(" ");
    } catch {
        return "";
    }
}

function normalizeProductAppearanceCueText(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function inferFallbackProductColor(normalizedText) {
    if (!normalizedText) {
        return "";
    }

    if (/(walnut|noyer|oak|chene|maple|erable|birch|bouleau|wood|bois|brown|brun|espresso|mocha|cognac|chocolat|rustic|rustique)/.test(normalizedText)) {
        return "brun";
    }

    if (/(white|blanc|ivory|ivoire|cream|creme)/.test(normalizedText)) {
        return "blanc";
    }

    if (/(black|noir|charcoal|anthracite)/.test(normalizedText)) {
        return "noir";
    }

    if (/(grey|gray|gris|graphite)/.test(normalizedText)) {
        return "gris";
    }

    if (/(beige|taupe|greige|sand|sable)/.test(normalizedText)) {
        return "beige";
    }

    if (/(blue|bleu|navy|marine)/.test(normalizedText)) {
        return "bleu";
    }

    if (/(green|vert|sage|sauge|olive)/.test(normalizedText)) {
        return "vert";
    }

    return "";
}

function inferFallbackProductMaterial(normalizedText) {
    if (!normalizedText) {
        return "";
    }

    if (/(wood look|wood-look|look wood|effet bois|bois imitation|imitation bois|grain de bois|wood grain|woodgrain|laminate wood|melamine wood|melamine oak|veneer|placage)/.test(normalizedText)) {
        return "bois imitation";
    }

    if (/(walnut|noyer|oak|chene|maple|erable|birch|bouleau|wood|bois)/.test(normalizedText)) {
        return "bois";
    }

    if (/(marble|marbre)/.test(normalizedText)) {
        return "marbre";
    }

    if (/(quartz)/.test(normalizedText)) {
        return "quartz";
    }

    if (/(porcelain|porcelaine|ceramic|ceramique)/.test(normalizedText)) {
        return "céramique";
    }

    return "";
}

function inferFallbackProductFinish(normalizedText, material) {
    if (!normalizedText) {
        return "";
    }

    if (/(wood look|wood-look|effet bois|bois imitation|imitation bois|wood grain|grain de bois|woodgrain|oak|chene|walnut|noyer)/.test(normalizedText) || material === "bois imitation") {
        return "grain de bois";
    }

    if (/(matte|mat)/.test(normalizedText)) {
        return "mat";
    }

    if (/(gloss|glossy|lustre|shiny|brillant|laque)/.test(normalizedText)) {
        return "brillant";
    }

    if (/(brushed|brosse|brosse)/.test(normalizedText)) {
        return "brossé";
    }

    return "";
}

function inferProductReferenceFallbackAppearance(productReference = {}, payload = {}, metadata = {}) {
    const cueText = normalizeProductAppearanceCueText([
        productReference.productTitle,
        productReference.summary,
        productReference.appearanceSignature,
        productReference.material,
        productReference.finish,
        productReference.dominantColor,
        metadata.productTitle,
        metadata.pageTitle,
        metadata.description,
        payload.productUrl,
        payload.note,
        productReference.category
    ].filter(Boolean).join(" "));
    const targetElement = String(productReference.targetElement || payload.preferredTargetElement || "").trim();
    const dominantColor = productReference.dominantColor || inferFallbackProductColor(cueText);
    const material = productReference.material || inferFallbackProductMaterial(cueText);
    const finish = productReference.finish || inferFallbackProductFinish(cueText, material);
    const normalizedTargetElement = normalizeProductAppearanceCueText(targetElement);
    const targetDescriptor = normalizedTargetElement.includes("meuble lavabo") || normalizedTargetElement.includes("vanity")
        ? "meuble lavabo"
        : normalizedTargetElement.includes("armoire") || normalizedTargetElement.includes("cabinet")
            ? "armoires"
            : targetElement || "produit";
    const appearanceSignature = productReference.appearanceSignature
        || (material === "bois imitation" || finish === "grain de bois"
            ? [targetDescriptor, dominantColor, "effet bois", "avec grain visible"].filter(Boolean).join(" ")
            : [targetDescriptor, dominantColor, material, finish].filter(Boolean).join(" "));

    return {
        material,
        finish,
        dominantColor,
        appearanceSignature
    };
}

function buildUrlOnlyProductReferenceMetadata(productUrl) {
    return {
        sourceUrl: productUrl,
        pageTitle: deriveProductTitleFromUrl(productUrl),
        productTitle: deriveProductTitleFromUrl(productUrl),
        description: "",
        merchantName: deriveMerchantNameFromUrl(productUrl),
        brandName: "",
        imageSource: "",
        imageCandidates: [],
        price: "",
        priceCurrency: "",
        packagePrice: 0,
        coverageSqFtPerUnit: 0,
        derivedPricePerSqFt: 0,
        pricingUnit: "",
        pricingSourceText: "",
        availability: "",
        authorName: ""
    };
}

function buildKnownMerchantProductMetadataFallback(productUrl = "") {
    const safeUrl = validateExternalProductUrl(productUrl);
    const fallbackTitle = deriveProductTitleFromUrl(safeUrl);

    try {
        const parsedUrl = new URL(safeUrl);
        const hostname = parsedUrl.hostname.toLowerCase();
        const pathname = parsedUrl.pathname.replace(/\/+$/, "") || "/";

        if (/(^|\.)graniteausommet\.com$/i.test(hostname)) {
            if (/\/comptoir-quartz-silestone-montreal-laval$/i.test(pathname)) {
                const imageSource = "https://images.squarespace-cdn.com/content/v1/5122c07fe4b0cbd2cf2c4d20/1705437610564-O1I4SDI8NQ9D8PXTGY5O/Quartz_Silestone_Montreal_Eclectic_Pearl.jpeg?format=1000w";

                return {
                    sourceUrl: safeUrl,
                    pageTitle: "Comptoir de Quartz Silestone",
                    productTitle: "Comptoir de Quartz Silestone",
                    description: "Collection quartz Silestone disponible chez Granite au Sommet.",
                    merchantName: "Granite au Sommet",
                    brandName: "Silestone",
                    imageSource,
                    imageCandidates: [imageSource],
                    price: "",
                    priceCurrency: "",
                    packagePrice: 0,
                    coverageSqFtPerUnit: 0,
                    derivedPricePerSqFt: 0,
                    pricingUnit: "",
                    pricingSourceText: "",
                    availability: "",
                    authorName: ""
                };
            }

            if (/\/comptoir-cuisine-granite-quartz-montreal-laval$/i.test(pathname)) {
                const imageSource = "https://images.squarespace-cdn.com/content/v1/5122c07fe4b0cbd2cf2c4d20/23e8b05d-efb7-42cb-a6ea-47ced6921c1b/comptoir-granite-orinocco.jpg?format=1000w";

                return {
                    sourceUrl: safeUrl,
                    pageTitle: "Comptoir de Granite",
                    productTitle: "Comptoir de Granite",
                    description: "Collection granite pour comptoirs de cuisine chez Granite au Sommet.",
                    merchantName: "Granite au Sommet",
                    brandName: "",
                    imageSource,
                    imageCandidates: [imageSource],
                    price: "",
                    priceCurrency: "",
                    packagePrice: 0,
                    coverageSqFtPerUnit: 0,
                    derivedPricePerSqFt: 0,
                    pricingUnit: "",
                    pricingSourceText: "",
                    availability: "",
                    authorName: ""
                };
            }
        }

        if (/(^|\.)granitemirage\.com$/i.test(hostname) && /\/galerie$/i.test(pathname)) {
            const imageSource = "https://static.wixstatic.com/media/7c6a9b_7baa55c38fec444dbc457bc78f8716ba.png/v1/fit/w_2500,h_1330,al_c/7c6a9b_7baa55c38fec444dbc457bc78f8716ba.png";

            return {
                sourceUrl: safeUrl,
                pageTitle: "Galerie Granite Mirage",
                productTitle: "Galerie Granite Mirage",
                description: "Galerie de comptoirs en granite, quartz et marbre chez Granite Mirage.",
                merchantName: "Granite Mirage",
                brandName: "",
                imageSource,
                imageCandidates: [imageSource],
                price: "",
                priceCurrency: "",
                packagePrice: 0,
                coverageSqFtPerUnit: 0,
                derivedPricePerSqFt: 0,
                pricingUnit: "",
                pricingSourceText: "",
                availability: "",
                authorName: ""
            };
        }

        if (/(^|\.)wilsonart\.com$/i.test(hostname) && (/\/quartz$/i.test(pathname) || /\/laminate-surfaces$/i.test(pathname))) {
            const imageSource = "https://images.wilsonart.com/media/wysiwyg/pageUpdate-images/WA-In-Stock-Hero.jpg";
            const isQuartzPage = /\/quartz$/i.test(pathname);

            return {
                sourceUrl: safeUrl,
                pageTitle: isQuartzPage ? "Wilsonart Quartz" : "Wilsonart Laminate Surfaces",
                productTitle: isQuartzPage ? "Wilsonart Quartz" : "Wilsonart Laminate Surfaces",
                description: isQuartzPage
                    ? "Collection de comptoirs quartz Wilsonart."
                    : "Collection de surfaces stratifiées Wilsonart.",
                merchantName: "Wilsonart",
                brandName: "Wilsonart",
                imageSource,
                imageCandidates: [imageSource],
                price: "",
                priceCurrency: "",
                packagePrice: 0,
                coverageSqFtPerUnit: 0,
                derivedPricePerSqFt: 0,
                pricingUnit: "",
                pricingSourceText: "",
                availability: "",
                authorName: ""
            };
        }

        if (/(^|\.)homedepot\.ca$/i.test(hostname)) {
            const productId = parsedUrl.pathname.match(/\/(\d{8,10})(?:[/?#]|$)/)?.[1]
                || parsedUrl.searchParams.get("productId")
                || parsedUrl.searchParams.get("sku")
                || "";

            if (productId) {
                const imageSource = `https://images.homedepot.ca/productimages/p_${productId}.jpg`;

                return {
                    sourceUrl: safeUrl,
                    pageTitle: fallbackTitle,
                    productTitle: fallbackTitle,
                    description: "",
                    merchantName: "Home Depot",
                    brandName: "",
                    imageSource,
                    imageCandidates: [imageSource],
                    price: "",
                    priceCurrency: "",
                    packagePrice: 0,
                    coverageSqFtPerUnit: 0,
                    derivedPricePerSqFt: 0,
                    pricingUnit: "",
                    pricingSourceText: "",
                    availability: "",
                    authorName: ""
                };
            }
        }
    } catch {
        return null;
    }

    return null;
}

function buildHtmlOnlyProductReferenceMetadata(productHtml, productUrl = "") {
    const html = String(productHtml || "");
    const resolvedPageUrl = productUrl ? validateExternalProductUrl(productUrl) : "";
    const knownFallback = resolvedPageUrl ? buildKnownMerchantProductMetadataFallback(resolvedPageUrl) : null;
    const jsonLdBlocks = extractJsonLdBlocks(html);
    const productJsonLd = jsonLdBlocks.find((entry) => {
        const entryType = Array.isArray(entry?.["@type"]) ? entry["@type"].join(" ") : entry?.["@type"];
        return typeof entryType === "string" && entryType.toLowerCase().includes("product");
    }) || null;
    const imageCandidates = prioritizeProductImageCandidates([
        ...collectHtmlImageCandidates(html, resolvedPageUrl),
        normalizeJsonLdImageValue(productJsonLd?.image)
    ]
        .filter(Boolean));
    const pageTitle = extractMetaTagValue(html, ["og:title", "twitter:title"]) || extractTitleTag(html);
    const description = extractMetaTagValue(html, ["og:description", "description", "twitter:description"])
        || String(productJsonLd?.description || "").trim();
    const merchantName = extractMetaTagValue(html, ["og:site_name", "application-name"])
        || String(productJsonLd?.brand?.name || productJsonLd?.brand || "").trim()
        || (resolvedPageUrl ? deriveMerchantNameFromUrl(resolvedPageUrl) : "");
    const productTitle = String(productJsonLd?.name || pageTitle || "").trim();
    const offerMetadata = normalizeOfferMetadata(productJsonLd?.offers);
    const brandName = String(productJsonLd?.brand?.name || productJsonLd?.brand || "").trim();
    const visibleText = stripHtmlToVisibleText(html).slice(0, 20000);
    const pricingSignals = extractTilePackagePricingSignals(
        [pageTitle, description, visibleText].filter(Boolean).join(" • "),
        offerMetadata.price,
        offerMetadata.priceCurrency
    );

    return {
        sourceUrl: resolvedPageUrl,
        pageTitle: pageTitle || knownFallback?.pageTitle || "",
        productTitle: productTitle || knownFallback?.productTitle || "",
        description,
        merchantName,
        brandName,
        imageSource: imageCandidates[0] || knownFallback?.imageSource || "",
        imageCandidates: Array.from(new Set([
            ...imageCandidates,
            ...(Array.isArray(knownFallback?.imageCandidates) ? knownFallback.imageCandidates : [])
        ].filter(Boolean))),
        price: offerMetadata.price
            || extractMetaTagValue(html, ["product:price:amount", "og:price:amount"]).trim()
            || (pricingSignals.price > 0 ? String(pricingSignals.price) : "")
            || extractFallbackVisiblePrice(html),
        priceCurrency: offerMetadata.priceCurrency
            || extractMetaTagValue(html, ["product:price:currency", "og:price:currency"]).trim()
            || pricingSignals.priceCurrency
            || "",
        packagePrice: pricingSignals.price,
        coverageSqFtPerUnit: pricingSignals.coverageSqFtPerUnit,
        derivedPricePerSqFt: pricingSignals.derivedPricePerSqFt,
        pricingUnit: pricingSignals.pricingUnit,
        pricingSourceText: pricingSignals.pricingSourceText,
        availability: offerMetadata.availability || "",
        authorName: ""
    };
}

function extractFallbackVisiblePrice(html) {
    const visibleText = stripHtmlToVisibleText(String(html || "")).slice(0, 15000);

    if (!visibleText) {
        return "";
    }

    const pricePatterns = [
        /(?:prix|price|notre prix|votre prix|prix courant|prix r[eé]gulier|prix r[eé]duit|prix web)\s*[:.]?\s*(\d[\d\s,.]*\d)\s*\$/i,
        /\$\s*(\d[\d\s,.]*\d)/,
        /(\d[\d\s,.]*\d)\s*\$/
    ];

    for (const pattern of pricePatterns) {
        const match = visibleText.match(pattern);

        if (!match?.[1]) {
            continue;
        }

        const rawValue = match[1].replace(/\s/g, "").replace(",", ".");
        const numericValue = Number.parseFloat(rawValue);

        if (Number.isFinite(numericValue) && numericValue >= 1 && numericValue <= 100000) {
            return String(numericValue);
        }
    }

    return "";
}

function normalizeOfferMetadata(offers) {
    const offerList = Array.isArray(offers) ? offers : offers ? [offers] : [];
    const firstOffer = offerList.find((entry) => entry && typeof entry === "object") || null;

    if (!firstOffer) {
        return {
            price: "",
            priceCurrency: "",
            availability: ""
        };
    }

    return {
        price: String(firstOffer.price || firstOffer.lowPrice || "").trim(),
        priceCurrency: String(firstOffer.priceCurrency || "").trim(),
        availability: String(firstOffer.availability || "").replace(/^https?:\/\/schema\.org\//i, "").trim()
    };
}

function parseLocaleNumber(value) {
    const normalizedValue = String(value || "")
        .replace(/\u00a0/g, " ")
        .replace(/\s+/g, "")
        .trim();

    if (!normalizedValue) {
        return 0;
    }

    const commaIndex = normalizedValue.lastIndexOf(",");
    const dotIndex = normalizedValue.lastIndexOf(".");
    let sanitizedValue = normalizedValue;

    if (commaIndex >= 0 && dotIndex >= 0) {
        sanitizedValue = commaIndex > dotIndex
            ? sanitizedValue.replace(/\./g, "").replace(",", ".")
            : sanitizedValue.replace(/,/g, "");
    } else if (commaIndex >= 0) {
        const fractionalPart = normalizedValue.slice(commaIndex + 1);
        sanitizedValue = fractionalPart.length <= 2
            ? normalizedValue.replace(",", ".")
            : normalizedValue.replace(/,/g, "");
    }

    sanitizedValue = sanitizedValue.replace(/[^0-9.-]/g, "");

    const parsedValue = Number.parseFloat(sanitizedValue);

    return Number.isFinite(parsedValue) ? parsedValue : 0;
}

function normalizeCurrencyCode(value) {
    const normalizedValue = String(value || "").trim().toUpperCase();

    if (!normalizedValue) {
        return "";
    }

    return normalizedValue === "$" ? "CAD" : normalizedValue;
}

function stripHtmlToVisibleText(html) {
    let text = String(html || "");
    // Remove script/style blocks using indexOf instead of backtracking regex
    let idx;
    while ((idx = text.toLowerCase().indexOf("<script")) !== -1) {
        const end = text.toLowerCase().indexOf("</script>", idx);
        text = text.slice(0, idx) + " " + (end !== -1 ? text.slice(end + 9) : "");
    }
    while ((idx = text.toLowerCase().indexOf("<style")) !== -1) {
        const end = text.toLowerCase().indexOf("</style>", idx);
        text = text.slice(0, idx) + " " + (end !== -1 ? text.slice(end + 8) : "");
    }
    // Strip remaining tags and collapse whitespace
    text = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    return decodeHtmlEntities(text).trim();
}

function extractTilePackagePricingSignals(text, fallbackPrice = "", fallbackCurrency = "") {
    const normalizedText = String(text || "").replace(/\u00a0/g, " ");

    if (!normalizedText) {
        return {
            price: 0,
            packagePrice: 0,
            coverageSqFtPerUnit: 0,
            derivedPricePerSqFt: 0,
            pricingUnit: "",
            pricingSourceText: "",
            priceCurrency: normalizeCurrencyCode(fallbackCurrency)
        };
    }

    const detectCurrencyFromText = (value = "", currentCurrency = "") => {
        if (currentCurrency) {
            return currentCurrency;
        }

        const normalizedValue = String(value || "").trim();
        const upperValue = normalizedValue.toUpperCase();

        if (upperValue.includes("USD")) {
            return "USD";
        }

        if (upperValue.includes("EUR") || normalizedValue.includes("€")) {
            return "EUR";
        }

        if (upperValue.includes("GBP") || normalizedValue.includes("£")) {
            return "GBP";
        }

        if (upperValue.includes("CAD") || normalizedValue.includes("$")) {
            return "CAD";
        }

        return "";
    };
    const priceTokenPattern = String.raw`(?:[$€£]\s*\d+(?:[.,]\d+)?(?:\s*(?:cad|usd|eur|gbp))?|\d+(?:[.,]\d+)?\s*(?:cad|usd|eur|gbp|[$€£]))`;
    const packageUnitPattern = String.raw`(?:bo[iî]te|box|case|carton|paquet|package|pkg)`;
    const surfaceUnitPattern = String.raw`(?:sq\.?\s*ft|sqft|square\s*feet?|ft²|pi²|pieds?\s*carr(?:é|e)s?|pieds?\s*carres?|pied\s*carr(?:é|e)?|square\s*foot)`;

    const coveragePatterns = [
        new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*${surfaceUnitPattern}\\s*(?:\\/|par|per)\\s*(${packageUnitPattern})`, "i"),
        new RegExp(`(${packageUnitPattern})[^\\d]{0,24}(\\d+(?:[.,]\\d+)?)\\s*${surfaceUnitPattern}`, "i")
    ];
    const directUnitPricePatterns = [
        new RegExp(`(${priceTokenPattern})\\s*(?:\\/|par|per|le|la)\\s*${surfaceUnitPattern}`, "i")
    ];
    const pricePatterns = [
        new RegExp(`(${priceTokenPattern})\\s*(?:\\/|par|per)\\s*(${packageUnitPattern})`, "i"),
        new RegExp(`(${packageUnitPattern})[^\\d]{0,24}(${priceTokenPattern})`, "i")
    ];
    let coverageSqFtPerUnit = 0;
    let pricingUnit = "";
    let pricingSourceText = "";

    for (const pattern of coveragePatterns) {
        const match = normalizedText.match(pattern);

        if (!match) {
            continue;
        }

        const numericCandidate = match[1] && /\d/.test(match[1]) ? match[1] : match[2];
        const unitCandidate = match[2] && !/\d/.test(match[2]) ? match[2] : match[1];
        coverageSqFtPerUnit = parseLocaleNumber(numericCandidate);
        pricingUnit = String(unitCandidate || "").trim().toLowerCase();
        pricingSourceText = match[0].trim();

        if (coverageSqFtPerUnit > 0) {
            break;
        }
    }

    let directPricePerSqFt = 0;
    let detectedCurrency = normalizeCurrencyCode(fallbackCurrency);

    for (const pattern of directUnitPricePatterns) {
        const match = normalizedText.match(pattern);

        if (!match) {
            continue;
        }

        const nextDirectPricePerSqFt = parseLocaleNumber(match[1]);

        if (nextDirectPricePerSqFt <= 0) {
            continue;
        }

        directPricePerSqFt = nextDirectPricePerSqFt;
        pricingSourceText = match[0].trim();
        detectedCurrency = detectCurrencyFromText(match[0], detectedCurrency);
        break;
    }

    const fallbackPackagePrice = parseLocaleNumber(fallbackPrice);
    let packagePrice = 0;
    let hasExplicitPackagePrice = false;

    for (const pattern of pricePatterns) {
        const match = normalizedText.match(pattern);

        if (!match) {
            continue;
        }

        const numericCandidate = match[1] && /\d/.test(match[1]) ? match[1] : match[2];
        const matchedText = match[0].toUpperCase();
        const nextPackagePrice = parseLocaleNumber(numericCandidate);

        if (nextPackagePrice <= 0) {
            continue;
        }

        packagePrice = nextPackagePrice;
        hasExplicitPackagePrice = true;
        pricingSourceText = pricingSourceText || match[0].trim();
        detectedCurrency = detectCurrencyFromText(match[0], detectedCurrency);

        break;
    }

    if (!hasExplicitPackagePrice && directPricePerSqFt <= 0 && fallbackPackagePrice > 0) {
        packagePrice = fallbackPackagePrice;
    }

    const derivedPricePerSqFt = directPricePerSqFt > 0
        ? directPricePerSqFt
        : (packagePrice > 0 && coverageSqFtPerUnit > 0
            ? Math.round((packagePrice / coverageSqFtPerUnit) * 100) / 100
            : 0);
    const resolvedCurrency = detectCurrencyFromText(fallbackPrice, detectedCurrency) || normalizeCurrencyCode(fallbackCurrency);

    return {
        price: packagePrice,
        packagePrice,
        coverageSqFtPerUnit,
        derivedPricePerSqFt,
        pricingUnit,
        pricingSourceText,
        priceCurrency: resolvedCurrency
    };
}

async function fetchPinterestOEmbedMetadata(productUrl) {
    try {
        const response = await axios.get("https://www.pinterest.com/oembed.json", {
            timeout: 15000,
            params: {
                url: productUrl
            },
            headers: {
                "User-Agent": "Mozilla/5.0"
            }
        });

        return {
            pageTitle: String(response.data?.title || "").trim(),
            productTitle: String(response.data?.title || "").trim(),
            merchantName: "Pinterest",
            imageSource: String(response.data?.thumbnail_url || "").trim(),
            description: String(response.data?.author_name || "").trim(),
            authorName: String(response.data?.author_name || "").trim()
        };
    } catch {
        return null;
    }
}

async function fetchProductReferencePageMetadata(productUrl, options = {}) {
    const safeUrl = validateExternalProductUrl(productUrl);
    const knownFallback = buildKnownMerchantProductMetadataFallback(safeUrl);
    const preferKnownFallback = Boolean(options?.preferKnownFallback);
    const isPinterestUrl = /(^|\.)pinterest\./i.test(new URL(safeUrl).hostname);
    const configuredTimeoutMs = Number(options?.timeoutMs);
    const requestTimeoutMs = Number.isFinite(configuredTimeoutMs) && configuredTimeoutMs >= 1000
        ? configuredTimeoutMs
        : 30000;
    let response;

    if (preferKnownFallback && knownFallback?.imageSource) {
        return knownFallback;
    }

    try {
        response = await axios.get(safeUrl, {
            timeout: requestTimeoutMs,
            maxRedirects: 5,
            maxContentLength: 512 * 1024,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
                Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
                "Accept-Language": "fr-CA,fr;q=0.9,en;q=0.8"
            }
        });
    } catch (error) {
        const statusCode = Number(error?.response?.status || 0);

        if (!statusCode && knownFallback?.imageSource) {
            return knownFallback;
        }

        if (statusCode === 404) {
            throw createHttpError(400, "La page produit fournie retourne 404. Vérifie l'URL ou ajoute plutôt une capture du produit.");
        }

        if (statusCode === 403) {
            throw createHttpError(400, "Le marchand bloque l'accès automatique à cette page. Ajoute plutôt une capture ou une image du produit.");
        }

        throw createHttpError(400, "Impossible d'ouvrir cette page produit automatiquement. Ajoute plutôt une capture ou une image du produit.");
    }
    const responseContentType = String(response.headers?.["content-type"] || "").toLowerCase();

    if (responseContentType.startsWith("image/")) {
        const resolvedImageUrl = response.request?.res?.responseUrl || safeUrl;

        return {
            sourceUrl: safeUrl,
            pageTitle: "",
            productTitle: resolvedImageUrl.split("/").pop()?.split("?")[0] || "Reference image",
            description: "",
            merchantName: deriveMerchantNameFromUrl(safeUrl),
            brandName: "",
            imageSource: resolvedImageUrl,
            imageCandidates: [resolvedImageUrl],
            price: "",
            priceCurrency: "",
            availability: "",
            authorName: ""
        };
    }

    const rawHtml = String(response.data || "");
    const html = rawHtml.length > 128 * 1024 ? rawHtml.slice(0, 128 * 1024) : rawHtml;
    const resolvedPageUrl = response.request?.res?.responseUrl || safeUrl;
    const jsonLdBlocks = extractJsonLdBlocks(html);
    const productJsonLd = jsonLdBlocks.find((entry) => {
        const entryType = Array.isArray(entry?.["@type"]) ? entry["@type"].join(" ") : entry?.["@type"];
        return typeof entryType === "string" && entryType.toLowerCase().includes("product");
    }) || null;
    const pinterestOEmbed = isPinterestUrl ? await fetchPinterestOEmbedMetadata(resolvedPageUrl) : null;
    const imageCandidates = prioritizeProductImageCandidates([
        ...(pinterestOEmbed?.imageSource ? [pinterestOEmbed.imageSource] : []),
        ...collectHtmlImageCandidates(html.slice(0, 80000), resolvedPageUrl),
        normalizeJsonLdImageValue(productJsonLd?.image)
    ]
        .filter(Boolean));
    const imageCandidate = imageCandidates[0] || "";
    const pageTitle = extractMetaTagValue(html, ["og:title", "twitter:title"]) || extractTitleTag(html);
    const description = extractMetaTagValue(html, ["og:description", "description", "twitter:description"])
        || String(productJsonLd?.description || pinterestOEmbed?.description || "").trim();
    const merchantName = extractMetaTagValue(html, ["og:site_name", "application-name"])
        || String(productJsonLd?.brand?.name || productJsonLd?.brand || "").trim()
        || String(pinterestOEmbed?.merchantName || "").trim()
        || deriveMerchantNameFromUrl(safeUrl);
    const productTitle = String(productJsonLd?.name || pageTitle || "").trim();
    const offerMetadata = normalizeOfferMetadata(productJsonLd?.offers);
    const brandName = String(productJsonLd?.brand?.name || productJsonLd?.brand || "").trim();
    const productImages = Array.from(new Set(imageCandidates));
    const pricingSignals = extractTilePackagePricingSignals(
        [pageTitle, description, stripHtmlToVisibleText(html.slice(0, 50000)).slice(0, 20000)].filter(Boolean).join(" • "),
        offerMetadata.price,
        offerMetadata.priceCurrency
    );
    const metaTagPrice = !offerMetadata.price
        ? (extractMetaTagValue(html, ["product:price:amount", "og:price:amount"]) || "").trim()
        : "";
    const metaTagPriceCurrency = metaTagPrice
        ? (extractMetaTagValue(html, ["product:price:currency", "og:price:currency"]) || "").trim()
        : "";
    const resolvedPrice = offerMetadata.price || metaTagPrice || extractFallbackVisiblePrice(html.slice(0, 50000));

    return {
        sourceUrl: resolvedPageUrl,
        pageTitle: pinterestOEmbed?.pageTitle || pageTitle || knownFallback?.pageTitle || "",
        productTitle: productTitle || knownFallback?.productTitle || "",
        description,
        merchantName,
        brandName,
        imageSource: imageCandidate || knownFallback?.imageSource || "",
        imageCandidates: Array.from(new Set([
            ...productImages,
            ...(Array.isArray(knownFallback?.imageCandidates) ? knownFallback.imageCandidates : [])
        ].filter(Boolean))),
        price: resolvedPrice,
        priceCurrency: pricingSignals.priceCurrency || metaTagPriceCurrency || offerMetadata.priceCurrency,
        packagePrice: pricingSignals.packagePrice,
        coverageSqFtPerUnit: pricingSignals.coverageSqFtPerUnit,
        derivedPricePerSqFt: pricingSignals.derivedPricePerSqFt,
        pricingUnit: pricingSignals.pricingUnit,
        pricingSourceText: pricingSignals.pricingSourceText,
        availability: offerMetadata.availability,
        authorName: pinterestOEmbed?.authorName || ""
    };
}

function getAIConfigurationSummary() {
    const roomUnderstandingRouting = getVisionRoutingSummary("room-understanding");
    const photoComparisonRouting = getVisionRoutingSummary("photo-comparison");
    const materialBoardRouting = getVisionRoutingSummary("material-board");
    const productReferenceRouting = getVisionRoutingSummary("product-reference");
    const preferredVisionProvider = roomUnderstandingRouting.preferredProvider;
    const visionProviderCandidates = roomUnderstandingRouting.providerCandidates;

    return {
        hasReplicateToken: hasUsableApiCredential(process.env.REPLICATE_API_TOKEN),
        defaultModelProfile: getDefaultModelProfile(),
        demoSafeModelProfile: getDemoSafeModelProfile(),
        availableModelProfiles: AVAILABLE_MODEL_PROFILES,
        richModel: getModelIdentifier(),
        simpleInteriorModel: getInteriorDesignModelIdentifier(),
        imageToImageModel: getImageToImageModelIdentifier(),
        roomEditModel: getRoomEditModelIdentifier(),
        inpaintModel: getInpaintModelIdentifier(),
        richFallbackModels: getGeneralFallbackModelIdentifiers(getModelIdentifier()).slice(1),
        simpleInteriorFallbackModels: getInteriorFallbackModelIdentifiers(getInteriorDesignModelIdentifier(), false).slice(1),
        imageToImageFallbackModels: getImageToImageFallbackModelIdentifiers(getImageToImageModelIdentifier()).slice(1),
        roomEditFallbackModels: getRoomEditFallbackModelIdentifiers(getRoomEditModelIdentifier()).slice(1),
        visionModel: getVisionModelIdentifier(),
        preferredVisionProvider,
        preferredVisionModel: roomUnderstandingRouting.preferredModel,
        configuredVisionProvider: roomUnderstandingRouting.configuredProvider,
        visionFallbacksEnabled: areVisionFallbacksEnabled(),
        visionProviderCandidates,
        availableVisionProviders: getAvailableVisionProviders(),
        openaiVisionModel: getOpenAIVisionModelIdentifier(),
        geminiVisionModel: getGeminiVisionModelIdentifier(),
        anthropicVisionModel: getAnthropicVisionModelIdentifier(),
        photoDepthModel: getPhotoDepthModelIdentifier(),
        referenceImageField: getReferenceImageFieldName(),
        referenceStrengthField: getReferenceStrengthFieldName(),
        providerRouting: {
            roomUnderstanding: roomUnderstandingRouting,
            photoComparison: photoComparisonRouting,
            materialBoardAnalysis: materialBoardRouting,
            productMatchingSupport: productReferenceRouting,
            wholeRoomConceptGeneration: {
                provider: "replicate",
                primaryModel: getInteriorDesignModelIdentifier(),
                fallbackModels: getInteriorFallbackModelIdentifiers(getInteriorDesignModelIdentifier(), false).slice(1)
            },
            localizedImageEditing: {
                provider: "replicate",
                imageToImageModel: getImageToImageModelIdentifier(),
                imageToImageFallbackModels: getImageToImageFallbackModelIdentifiers(getImageToImageModelIdentifier()).slice(1),
                roomEditModel: getRoomEditModelIdentifier(),
                roomEditFallbackModels: getRoomEditFallbackModelIdentifiers(getRoomEditModelIdentifier()).slice(1),
                inpaintModel: getInpaintModelIdentifier(),
                inpaintFallbackModels: getInpaintFallbackModelIdentifiers(getInpaintModelIdentifier()).slice(1),
                sensitiveInpaintFallbackModels: getSensitiveInpaintFallbackModelIdentifiers(getInpaintModelIdentifier()).slice(1)
            }
        }
    };
}

function isSeedreamModel(modelIdentifier) {
    return typeof modelIdentifier === "string" && /seedream-(4\.5|5-lite|5)/.test(modelIdentifier);
}

function isFluxDevModel(modelIdentifier) {
    return typeof modelIdentifier === "string" && modelIdentifier.includes("flux-dev");
}

function isFluxSchnellModel(modelIdentifier) {
    return typeof modelIdentifier === "string" && modelIdentifier.includes("flux-schnell");
}

function isFluxKontextModel(modelIdentifier) {
    return typeof modelIdentifier === "string" && modelIdentifier.includes("flux-kontext");
}

function isFlux2ProModel(modelIdentifier) {
    return typeof modelIdentifier === "string" && (modelIdentifier.includes("flux-2-pro") || modelIdentifier.includes("flux-2-max") || modelIdentifier.includes("flux-2-flex"));
}

function isSdxlLightningModel(modelIdentifier) {
    return typeof modelIdentifier === "string" && modelIdentifier.includes("sdxl-lightning-4step");
}

function isSdxlBaseModel(modelIdentifier) {
    return typeof modelIdentifier === "string" && modelIdentifier.includes("stability-ai/sdxl");
}

function isStableDiffusionInpaintingModel(modelIdentifier) {
    return typeof modelIdentifier === "string" && modelIdentifier.includes("stable-diffusion-inpainting");
}

function isLucaTacoSdxlInpaintingModel(modelIdentifier) {
    return typeof modelIdentifier === "string" && modelIdentifier.includes("lucataco/sdxl-inpainting");
}

function isFluxDevInpaintingModel(modelIdentifier) {
    return typeof modelIdentifier === "string" && modelIdentifier.includes("flux-dev-inpainting");
}

function isBriaGenfillModel(modelIdentifier) {
    return typeof modelIdentifier === "string" && modelIdentifier.includes("bria/genfill");
}

function isGeminiFlashImageModel(modelIdentifier) {
    return typeof modelIdentifier === "string"
        && (modelIdentifier.includes("nano-banana") || modelIdentifier.includes("gemini-2.5-flash-image"));
}

function clampNumber(value, minimum, maximum, fallbackValue) {
    if (!Number.isFinite(value)) {
        return fallbackValue;
    }

    return Math.min(Math.max(value, minimum), maximum);
}

function sleep(milliseconds) {
    return new Promise((resolve) => {
        setTimeout(resolve, milliseconds);
    });
}

function getReplicateMinRequestIntervalMs() {
    const configuredValue = Number(process.env.REPLICATE_MIN_REQUEST_INTERVAL_MS);

    if (!Number.isFinite(configuredValue) || configuredValue < 0) {
        return DEFAULT_REPLICATE_MIN_REQUEST_INTERVAL_MS;
    }

    return configuredValue;
}

function getReplicateMax429Retries() {
    const configuredValue = Number(process.env.REPLICATE_MAX_429_RETRIES);

    if (!Number.isInteger(configuredValue) || configuredValue < 0) {
        return DEFAULT_REPLICATE_MAX_429_RETRIES;
    }

    return configuredValue;
}

function getReplicateRequestTimeoutMs() {
    const configuredValue = Number(process.env.REPLICATE_REQUEST_TIMEOUT_MS);

    if (!Number.isFinite(configuredValue) || configuredValue < 10000) {
        return DEFAULT_REPLICATE_REQUEST_TIMEOUT_MS;
    }

    return configuredValue;
}

function extractRetryAfterSeconds(error) {
    const directRetryAfter = Number(
        error?.response?.data?.retry_after
        ?? error?.details?.retryAfterSeconds
        ?? error?.retry_after
    );

    if (Number.isFinite(directRetryAfter) && directRetryAfter > 0) {
        return directRetryAfter;
    }

    const message = typeof error?.message === "string" ? error.message : "";
    const explicitRetryAfter = message.match(/"retry_after"\s*:\s*(\d+)/i);

    if (explicitRetryAfter) {
        return Number(explicitRetryAfter[1]);
    }

    const approximateRetryAfter = message.match(/resets in ~([0-9]+)s/i);

    if (approximateRetryAfter) {
        return Number(approximateRetryAfter[1]);
    }

    return null;
}

function isReplicateRateLimitError(error) {
    const statusCode = error?.statusCode || error?.status || error?.response?.status;

    if (statusCode === 429) {
        return true;
    }

    return typeof error?.message === "string"
        && error.message.includes("status 429 Too Many Requests");
}

function normalizeReplicateRateLimitError(error) {
    if (!isReplicateRateLimitError(error)) {
        return error;
    }

    const retryAfterSeconds = extractRetryAfterSeconds(error);

    error.statusCode = 429;
    error.details = {
        ...(error.details && typeof error.details === "object" ? error.details : {}),
        retryAfterSeconds: retryAfterSeconds || Math.ceil(getReplicateMinRequestIntervalMs() / 1000)
    };

    return error;
}

async function waitForReplicatePredictionSlot() {
    const waitTimeMs = (lastReplicatePredictionRequestAt + getReplicateMinRequestIntervalMs()) - Date.now();

    if (waitTimeMs > 0) {
        await sleep(waitTimeMs);
    }
}

async function enqueueReplicatePrediction(task) {
    const queuedTask = replicatePredictionQueue
        .catch(() => undefined)
        .then(async () => task());

    replicatePredictionQueue = queuedTask.then(() => undefined, () => undefined);

    return queuedTask;
}

async function createReplicateClient() {
    const token = process.env.REPLICATE_API_TOKEN;

    if (!token) {
        throw createHttpError(500, "REPLICATE_API_TOKEN est requis pour appeler Replicate.");
    }

    const replicateModule = await import("replicate");
    const Replicate = replicateModule.default;

    return new Replicate({ auth: token });
}

function getImageDimensions(imageSize) {
    if (typeof imageSize !== "string") {
        return { width: 1024, height: 768 };
    }

    const match = imageSize.match(/^(\d+)x(\d+)$/i);

    if (!match) {
        return { width: 1024, height: 768 };
    }

    return {
        width: Number(match[1]),
        height: Number(match[2])
    };
}

function getSourceLockedInpaintDimensions(payload = {}, fallbackImageSize = "") {
    const sourceWidth = Number(payload?.image?.width || 0);
    const sourceHeight = Number(payload?.image?.height || 0);

    if (Number.isFinite(sourceWidth) && Number.isFinite(sourceHeight) && sourceWidth > 0 && sourceHeight > 0) {
        return {
            width: sourceWidth,
            height: sourceHeight,
            lockedToSource: true
        };
    }

    return {
        ...getImageDimensions(fallbackImageSize),
        lockedToSource: false
    };
}

function getGreatestCommonDivisor(left, right) {
    let a = Math.abs(Math.trunc(left));
    let b = Math.abs(Math.trunc(right));

    while (b !== 0) {
        const remainder = a % b;
        a = b;
        b = remainder;
    }

    return a || 1;
}

function getClosestFluxAspectRatio(width, height) {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        return "1:1";
    }

    const divisor = getGreatestCommonDivisor(width, height);
    const simplifiedAspectRatio = `${Math.round(width / divisor)}:${Math.round(height / divisor)}`;

    if (FLUX_ASPECT_RATIOS.includes(simplifiedAspectRatio)) {
        return simplifiedAspectRatio;
    }

    const targetRatio = width / height;
    let closestAspectRatio = "1:1";
    let closestDistance = Number.POSITIVE_INFINITY;

    for (const aspectRatio of FLUX_ASPECT_RATIOS) {
        const [aspectWidth, aspectHeight] = aspectRatio.split(":").map(Number);
        const distance = Math.abs((aspectWidth / aspectHeight) - targetRatio);

        if (distance < closestDistance) {
            closestDistance = distance;
            closestAspectRatio = aspectRatio;
        }
    }

    return closestAspectRatio;
}

function getFluxMegapixels(width, height) {
    const megapixels = (width * height) / 1000000;

    if (!Number.isFinite(megapixels) || megapixels <= 0.5) {
        return "0.25";
    }

    return "1";
}

function getSeedreamOutputSize(width, height) {
    const longestEdge = Math.max(Number(width) || 0, Number(height) || 0);

    return longestEdge > 2048 ? "4K" : "2K";
}

function normalizeConditioningImages(referenceImageInput) {
    if (Array.isArray(referenceImageInput)) {
        return referenceImageInput
            .map((value) => (typeof value === "string" ? value.trim() : ""))
            .filter(Boolean);
    }

    if (typeof referenceImageInput === "string" && referenceImageInput.trim()) {
        return [referenceImageInput.trim()];
    }

    return [];
}

function buildEditConditioningImages(baseImage, referenceImage, sourceLockImage = "") {
    const normalizedBaseImage = typeof baseImage === "string" ? baseImage.trim() : "";
    const normalizedReferenceImage = typeof referenceImage === "string" ? referenceImage.trim() : "";
    const normalizedSourceLockImage = typeof sourceLockImage === "string" ? sourceLockImage.trim() : "";

    const orderedImages = [normalizedBaseImage, normalizedSourceLockImage, normalizedReferenceImage]
        .filter(Boolean);

    if (orderedImages.length === 0) {
        return [];
    }

    return orderedImages.filter((value, index) => orderedImages.indexOf(value) === index);
}

function buildStandardImageInput(width, height, prompt) {
    return {
        prompt,
        negative_prompt: "low quality, blurry, text, watermark, people, distorted geometry, duplicate objects",
        width,
        height,
        num_outputs: 1,
        guidance_scale: 7.5,
        num_inference_steps: 40,
        scheduler: "K_EULER"
    };
}

function buildModelInput(modelIdentifier, prompt, imageSize, referenceImageInput) {
    const { width, height } = getImageDimensions(imageSize);
    const conditioningImages = normalizeConditioningImages(referenceImageInput);
    const primaryConditioningImage = conditioningImages[0] || null;

    if (isGeminiFlashImageModel(modelIdentifier)) {
        const hasMultiImageRef = conditioningImages.length > 1;
        const isRoomLevelRef = hasMultiImageRef && /(?:Pass \d|inspiration|renovation|rénovation|fixture|finish|cuisine complète|kitchen|salle de bain|bathroom|transform)/i.test(prompt);
        const geminiPrefix = hasMultiImageRef
            ? (isRoomLevelRef
                ? "ROOM REFERENCE: The first image is the source room to renovate. The second image is the inspiration/model room. Transform the source room to match the style, materials, finishes, fixtures, colors, lighting, and overall aesthetic of the inspiration room, while preserving the source room architecture, layout, and camera angle."
                : "MATERIAL REFERENCE: The first image is the room to edit. The second image is the exact material/product reference to apply. Reproduce the precise visual pattern, motif, design, texture, and color palette from the second image onto the target surface in the first image, while preserving the room perspective and camera angle.")
            : "";
        const geminiPrompt = geminiPrefix ? `${geminiPrefix}\n\n${prompt}` : prompt;
        const input = {
            prompt: geminiPrompt,
            output_format: "png"
        };

        if (conditioningImages.length > 0) {
            input.image_input = conditioningImages;
            input.aspect_ratio = "match_input_image";
        } else {
            input.aspect_ratio = getClosestFluxAspectRatio(width, height);
        }

        return input;
    }

    if (isFluxKontextModel(modelIdentifier)) {
        const input = {
            prompt,
            output_format: primaryConditioningImage ? "jpg" : "png",
            output_quality: primaryConditioningImage ? 95 : 100,
            prompt_upsampling: false,
            safety_tolerance: primaryConditioningImage ? 5 : 6
        };

        if (primaryConditioningImage) {
            input.input_image = primaryConditioningImage;
            input.aspect_ratio = "match_input_image";
        } else {
            input.aspect_ratio = getClosestFluxAspectRatio(width, height);
        }

        return input;
    }

    if (isFlux2ProModel(modelIdentifier)) {
        const hasMultipleImages = conditioningImages.length > 1;
        const hasSingleImage = conditioningImages.length === 1;
        const isRoomEditTask = hasMultipleImages && /(?:Pass \d|inspiration|renovation|rénovation|fixture|finish|cuisine|kitchen|salle de bain|bathroom|transform|renovate|rénover)/i.test(prompt);
        let flux2Prompt;
        if (isRoomEditTask) {
            flux2Prompt = `Edit image 1 to match the design style, cabinet shapes, materials, finishes, fixtures, and aesthetic of image 2. Preserve the room architecture, layout, camera angle, and dimensions of image 1 exactly. ${prompt}`;
        } else if (hasSingleImage) {
            flux2Prompt = `EDIT MODE: The attached image is the source room to modify. Preserve the exact room architecture, walls, ceiling, floor layout, window and door positions, camera angle, focal length, and overall composition. Apply only the requested change below — do not redesign the room, do not regenerate it from scratch, do not change the camera viewpoint. ${prompt}`;
        } else {
            flux2Prompt = prompt;
        }
        const input = {
            prompt: flux2Prompt,
            output_format: "png",
            output_quality: 95,
            safety_tolerance: 2,
            resolution: "2 MP"
        };

        if (conditioningImages.length > 0) {
            input.input_images = conditioningImages;
            input.aspect_ratio = "match_input_image";
        } else {
            input.aspect_ratio = getClosestFluxAspectRatio(width, height);
        }

        return input;
    }

    if (isFluxDevModel(modelIdentifier) || isFluxSchnellModel(modelIdentifier)) {
        const isRemovalIntent = /\b(remov|delet|erase|retir|enlev|supprim|without the|sans l[ea]|vide|empty|bare wall|bare floor|no toilet|no vanity|no tub|pas de)\b/i.test(prompt);
        const input = {
            prompt,
            aspect_ratio: getClosestFluxAspectRatio(width, height),
            output_format: "png",
            output_quality: 100,
            num_outputs: 1,
            disable_safety_checker: false,
            go_fast: isFluxSchnellModel(modelIdentifier),
            megapixels: getFluxMegapixels(width, height)
        };

        if (isFluxSchnellModel(modelIdentifier)) {
            input.num_inference_steps = 4;
        } else {
            input.guidance = isRemovalIntent ? 5 : 3;
            input.num_inference_steps = isRemovalIntent ? 32 : 28;
        }

        if (primaryConditioningImage) {
            input.image = primaryConditioningImage;
            input.prompt_strength = isRemovalIntent ? 0.82 : 0.65;
        }

        return input;
    }

    if (isSeedreamModel(modelIdentifier)) {
        const hasSeedreamConditioning = conditioningImages.length > 0;
        const hasMultipleConditioningImages = conditioningImages.length > 1;
        const cameraLockPrefix = "CAMERA LOCK: Reproduce the exact camera position, focal length, zoom level, field of view, and perspective of the first input image. The same walls, floor area, ceiling, and room proportions must remain visible in identical framing. Do not pan, tilt, zoom, rotate, widen, narrow, or shift the viewpoint.";
        const isRoomLevelReference = hasMultipleConditioningImages && /(?:Pass \d|inspiration|renovation|rénovation|fixture|finish|cuisine complète|kitchen|salle de bain|bathroom|transform)/i.test(prompt);
        const materialReferencePrefix = hasMultipleConditioningImages
            ? (isRoomLevelReference
                ? "ROOM REFERENCE: The second attached image is the inspiration/model room. Transform the source room in image 1 to match the style, materials, finishes, fixtures, colors, lighting, and overall aesthetic of the reference room in image 2. Strictly preserve the source room architecture, layout dimensions, and camera angle."
                : "MATERIAL REFERENCE: The second attached image is the exact material/product reference tile or finish to apply. Reproduce the precise visual pattern, motif, design, texture, color palette, and surface detail from that reference image tile-by-tile onto the target surface. Do not invent a different pattern — copy the reference pattern as faithfully as possible while respecting the room perspective and scale.")
            : "";
        const seedreamPrompt = hasSeedreamConditioning
            ? [cameraLockPrefix, materialReferencePrefix, prompt].filter(Boolean).join("\n\n")
            : prompt;
        const input = {
            prompt: seedreamPrompt,
            size: hasSeedreamConditioning ? "2K" : getSeedreamOutputSize(width, height),
            max_images: 1,
            sequential_image_generation: "disabled"
        };

        if (hasSeedreamConditioning) {
            input.image_input = conditioningImages;
            input.aspect_ratio = "match_input_image";
        } else {
            input.aspect_ratio = getClosestFluxAspectRatio(width, height);
        }

        return input;
    }

    if (isSdxlLightningModel(modelIdentifier)) {
        const input = {
            prompt,
            negative_prompt: "worst quality, low quality",
            width: clampNumber(width, 256, 1280, 1024),
            height: clampNumber(height, 256, 1280, 1024),
            num_outputs: 1,
            guidance_scale: 0,
            num_inference_steps: 4,
            scheduler: "K_EULER"
        };

        if (primaryConditioningImage) {
            input.image = primaryConditioningImage;
            input.prompt_strength = 0.65;
        }

        return input;
    }

    const input = buildStandardImageInput(width, height, prompt);

    if (primaryConditioningImage) {
        input[getReferenceImageFieldName()] = primaryConditioningImage;
        input[getReferenceStrengthFieldName()] = 0.65;
    }

    return input;
}

function normalizeInpaintDimension(value, fallbackValue) {
    const normalizedValue = Number(value);

    if (!Number.isFinite(normalizedValue) || normalizedValue <= 0) {
        return fallbackValue;
    }

    return Math.round(normalizedValue / 64) * 64;
}

function buildInpaintInput(modelIdentifier, payload) {
    const sourceImage = payload?.image?.source;
    const maskImage = payload?.mask?.source;

    if (!sourceImage) {
        throw createHttpError(400, "L'image source est requise pour l'inpainting.");
    }

    if (!maskImage) {
        throw createHttpError(400, "Le masque est requis pour l'inpainting.");
    }

    const { width, height } = getSourceLockedInpaintDimensions(payload, payload.imageSize);
    const input = {
        prompt: payload.prompt,
        image: resolveReplicateFileInput(sourceImage),
        mask: resolveReplicateFileInput(maskImage),
        negative_prompt: payload.negativePrompt || "low quality, blurry, text, watermark, people, distorted geometry, duplicate objects",
        num_outputs: 1
    };

    if (isFluxDevInpaintingModel(modelIdentifier)) {
        input.width = clampNumber(width, 128, 2048, 1024);
        input.height = clampNumber(height, 128, 2048, 1024);
        input.guidance_scale = 7;
        input.num_inference_steps = 28;
        input.output_format = "png";
        input.output_quality = 95;
        input.strength = typeof payload.promptStrength === "number"
            ? clampNumber(payload.promptStrength, 0.1, 1, 0.9)
            : 0.9;

        return attachOptionalInpaintReferenceImage(input, modelIdentifier, payload);
    }

    if (isBriaGenfillModel(modelIdentifier)) {
        delete input.num_outputs;
        input.negative_prompt = payload.negativePrompt || "low quality, blurry, distorted geometry";
        input.preserve_alpha = false;
        input.content_moderation = false;
        input.sync = true;

        return attachOptionalInpaintReferenceImage(input, modelIdentifier, payload);
    }

    if (isSdxlBaseModel(modelIdentifier)) {
        input.width = normalizeInpaintDimension(width, 1024);
        input.height = normalizeInpaintDimension(height, 1024);
        input.guidance_scale = 7.5;
        input.num_inference_steps = 40;
        input.refine = "no_refiner";
        input.apply_watermark = false;
        input.prompt_strength = typeof payload.promptStrength === "number"
            ? clampNumber(payload.promptStrength, 0, 1, 0.8)
            : 0.8;

        return attachOptionalInpaintReferenceImage(input, modelIdentifier, payload);
    }

    if (isLucaTacoSdxlInpaintingModel(modelIdentifier)) {
        input.guidance_scale = 8;
        input.steps = 20;
        input.scheduler = "K_EULER";
        input.strength = typeof payload.promptStrength === "number"
            ? clampNumber(payload.promptStrength, 0.01, 1, 0.7)
            : 0.7;

        return attachOptionalInpaintReferenceImage(input, modelIdentifier, payload);
    }

    if (isStableDiffusionInpaintingModel(modelIdentifier)) {
        input.width = normalizeInpaintDimension(width, 512);
        input.height = normalizeInpaintDimension(height, 512);
        input.guidance_scale = 7.5;
        input.num_inference_steps = 50;
        input.scheduler = "DPMSolverMultistep";

        return attachOptionalInpaintReferenceImage(input, modelIdentifier, payload);
    }

    // Flux-Fill-Pro / Flux-Fill-Dev (Black Forest Labs) only accept prompt + image + mask
    // (plus optional steps, guidance, output_format). Width/height are derived
    // from the input image automatically. Passing extra params can confuse the
    // schema so we keep the input minimal.
    const lowerModelId = String(modelIdentifier || "").toLowerCase();
    if (lowerModelId.includes("flux-fill")) {
        input.steps = 40;
        input.guidance = 30;
        input.output_format = "png";
        input.safety_tolerance = 5;
        input.prompt_upsampling = false;

        return attachOptionalInpaintReferenceImage(input, modelIdentifier, payload);
    }

    input.width = normalizeInpaintDimension(width, 1024);
    input.height = normalizeInpaintDimension(height, 1024);
    input.guidance_scale = 7.5;
    input.num_inference_steps = 40;

    return attachOptionalInpaintReferenceImage(input, modelIdentifier, payload);
}

function buildInpaintReferenceRefinementPrompt(payload, options = {}) {
    const targetElement = String(payload?.targetElement || "the already edited area").trim();
    const normalizedTargetElement = normalizeTextureGuideTarget(targetElement);
    const hasLiteralGuide = Boolean(options.literalGuideAttached);
    const isFloorTarget = normalizedTargetElement === "plancher" || normalizedTargetElement === "tuiles de sol";

    return [
        `Use image 1 as the base room image and preserve its composition, geometry, lighting, and boundaries exactly.`,
        hasLiteralGuide
            ? `Use image 2 as a literal placement guide showing the exact intended installed pattern for ${targetElement} inside the already edited footprint.`
            : `Use image 2 as the product reference image for ${targetElement}.`,
        hasLiteralGuide ? `Use image 3 as the raw product reference image for material truth.` : "",
        `Treat the attached product photo as the exact product to reproduce, not a similar substitute.`,
        `Refine only the already edited ${targetElement} so it matches the product reference more closely in material, finish, scale rhythm, pattern, and color.`,
        `Replicate the exact visible product identity, silhouette, edge detail, finish, pattern direction, and hardware cues from the reference photo whenever they are visible.`,
        isFloorTarget ? `Keep the floor-plane perspective, vanishing direction, module size, and grout spacing realistic to the room.` : "",
        isFloorTarget ? `Do not reinterpret the floor as a different tile size, different plank width, diagonal layout, herringbone, chevron, mosaic, or oversized slab unless the reference explicitly shows that exact format.` : "",
        hasLiteralGuide ? `Match the visible motif from the literal guide as closely as possible while keeping the room realistic.` : "",
        `Do not move the edited footprint. Do not expand onto adjacent wall, countertop, cabinets, trim, hood, sink, or fixtures.`,
        `Keep all unedited regions unchanged.`
    ].filter(Boolean).join(" ");
}

function shouldRunInpaintReferenceRefinement(payload, referenceImageApplied = false) {
    /* The reference-refinement pass is a second AI render (nano-banana)
       that runs after every inpaint to "polish" textures using the
       reference image. In practice it noticeably changes the finish,
       sharpness and overall look of every edit — users perceive it as
       the photo becoming a different image with each retouche.
       Disabled by default. Re-enable with INPAINT_REFERENCE_REFINEMENT_ENABLED=true. */
    if (String(process.env.INPAINT_REFERENCE_REFINEMENT_ENABLED || "").trim().toLowerCase() !== "true") {
        return false;
    }

    const hasReferenceImage = Boolean(payload?.referenceImage?.source);

    if (!hasReferenceImage) {
        return false;
    }

    if (!payload?.optimizeForSpeed) {
        return true;
    }

    return !referenceImageApplied;
}

async function buildInpaintReferenceRefinementInput(modelIdentifier, baseImageUrl, referenceImageSource, payload) {
    const literalGuideBuffer = supportsLiteralSurfaceGuide(payload)
        ? await buildLiteralSurfaceGuideBuffer({
            imageSource: baseImageUrl,
            maskSource: payload?.mask?.source,
            referenceImageSource
        })
        : null;
    const prompt = buildInpaintReferenceRefinementPrompt(payload, { literalGuideAttached: Boolean(literalGuideBuffer) });
    const resolvedReferenceImageSource = resolveReplicateFileInput(referenceImageSource);
    const imageInput = literalGuideBuffer
        ? [baseImageUrl, literalGuideBuffer, resolvedReferenceImageSource]
        : [baseImageUrl, resolvedReferenceImageSource];

    const input = {
        prompt,
        image_input: imageInput,
        aspect_ratio: "match_input_image",
        output_format: "png"
    };

    if (isGeminiFlashImageModel(modelIdentifier)) {
        return {
            input,
            literalGuideApplied: Boolean(literalGuideBuffer)
        };
    }

    return {
        input,
        literalGuideApplied: Boolean(literalGuideBuffer)
    };
}

async function refineInpaintResultWithReferenceImage(replicate, imageUrl, payload) {
    const referenceImageSource = payload?.referenceImage?.source;

    if (!referenceImageSource) {
        return {
            imageUrl,
            applied: false,
            modelIdentifier: "",
            literalGuideApplied: false
        };
    }

    const modelIdentifiers = getInpaintReferenceRefinerModelIdentifiers();

    if (modelIdentifiers.length === 0) {
        return {
            imageUrl,
            applied: false,
            modelIdentifier: "",
            literalGuideApplied: false
        };
    }

    let lastError = null;

    for (const modelIdentifier of modelIdentifiers) {
        try {
            const refinementInput = await buildInpaintReferenceRefinementInput(modelIdentifier, imageUrl, referenceImageSource, payload);
            const output = await runReplicateModel(
                replicate,
                modelIdentifier,
                refinementInput.input
            );
            const refinedImageUrl = await verifyImageUrl(await extractImageUrl(output));

            if (!refinedImageUrl) {
                throw createHttpError(502, "Le modele de raffinement reference n'a pas retourne d'image exploitable.", output);
            }

            return {
                imageUrl: refinedImageUrl,
                applied: true,
                modelIdentifier,
                literalGuideApplied: Boolean(refinementInput.literalGuideApplied),
                output,
                errorMessage: ""
            };
        } catch (error) {
            if (isReplicateSensitiveContentError(error)) {
                return {
                    imageUrl,
                    applied: false,
                    modelIdentifier: "",
                    literalGuideApplied: false,
                    errorMessage: "Reference refinement skipped after provider sensitivity filtering."
                };
            }

            lastError = error;
        }
    }

    return {
        imageUrl,
        applied: false,
        modelIdentifier: "",
        literalGuideApplied: false,
        errorMessage: typeof lastError?.message === "string" ? lastError.message : ""
    };
}

async function extractImageUrl(output) {
    if (Array.isArray(output) && output.length > 0) {
        return extractImageUrl(output[0]);
    }

    if (typeof output === "string") {
        return output;
    }

    if (output && typeof output === "object") {
        if (typeof output.url === "function") {
            const urlResult = output.url();
            return typeof urlResult === "string" ? urlResult : String(urlResult);
        }

        if (typeof output.href === "string") {
            return output.href;
        }

        if (typeof output.toString === "function") {
            const serializedOutput = output.toString();

            if (serializedOutput && serializedOutput !== "[object Object]") {
                return serializedOutput;
            }
        }
    }

    return null;
}

async function verifyImageUrl(imageUrl) {
    if (!imageUrl) {
        return null;
    }

    try {
        await axios.head(imageUrl, { timeout: 10000 });
    } catch (error) {
        return imageUrl;
    }

    return imageUrl;
}

function shouldFallbackToDefaultModel(error) {
    return Boolean(
        error &&
        typeof error.message === "string" &&
        error.message.includes("status 404 Not Found")
    );
}

function isReplicateSensitiveContentError(error) {
    const message = String(error?.message || "").toLowerCase();

    if (!message) {
        return false;
    }

    return message.includes("flagged as sensitive")
        || message.includes("input or output was flagged as sensitive")
        || message.includes("(e005)")
        || message.includes("prediction failed: the input or output was flagged as sensitive");
}

function normalizeWhitespace(value) {
    return String(value || "")
        .replace(/\s+/g, " ")
        .trim();
}

function buildSafeInpaintRetryPrompt(payload) {
    const normalizedTargetElement = normalizeWhitespace(payload?.targetElement || "fixture").toLowerCase();
    const roomKind = normalizeWhitespace(payload?.roomKind || "interior").toLowerCase();
    const referenceHints = [
        payload?.productReference?.appearanceSignature,
        payload?.productReference?.summary,
        payload?.productReference?.finish,
        payload?.productReference?.material
    ]
        .map((value) => normalizeWhitespace(value))
        .filter(Boolean)
        .slice(0, 2)
        .join(", ");

    return [
        `Photorealistic ${roomKind || "interior"} renovation edit.`,
        `Replace only the installed ${normalizedTargetElement || "fixture"} inside the masked area.`,
        "Keep the exact existing mounting point, plumbing point, perspective, and realistic room scale.",
        "Keep the sink, countertop, cabinetry, walls, lighting, and every unmasked area unchanged.",
        referenceHints ? `Match the attached product reference style and finish: ${referenceHints}.` : "Match the attached product reference style and finish.",
        "No people. No body parts. No additional fixtures."
    ].filter(Boolean).join(" ");
}

function buildSafeInpaintRetryNegativePrompt(payload) {
    const fragments = [
        "people",
        "hands",
        "face",
        "body",
        "nudity",
        "giant faucet",
        "floating faucet",
        "duplicate fixtures",
        "distorted geometry",
        "watermark",
        "text",
        "blurry"
    ];
    const existing = normalizeWhitespace(payload?.negativePrompt || "");

    return Array.from(new Set([
        ...fragments,
        ...existing.split(",").map((entry) => normalizeWhitespace(entry)).filter(Boolean)
    ])).join(", ");
}

function buildSensitiveRetryInpaintPayload(payload) {
    return {
        ...payload,
        prompt: buildSafeInpaintRetryPrompt(payload),
        negativePrompt: buildSafeInpaintRetryNegativePrompt(payload),
        promptStrength: typeof payload?.promptStrength === "number"
            ? Math.min(Math.max(payload.promptStrength, 0.45), 0.72)
            : 0.6
    };
}

function shouldAttemptNoOpRecovery(payload) {
    return normalizeWhitespace(payload?.targetElement).toLowerCase() === "robinetterie";
}

function buildNoOpRecoveryInpaintPayload(payload) {
    const normalizedTargetElement = normalizeWhitespace(payload?.targetElement || "fixture").toLowerCase();
    const normalizedPrompt = normalizeWhitespace(payload?.prompt || "");
    const existingNegativePrompt = normalizeWhitespace(payload?.negativePrompt || "");
    const extraNegativeTerms = [
        `unchanged ${normalizedTargetElement || "fixture"}`,
        `same ${normalizedTargetElement || "fixture"}`,
        `original ${normalizedTargetElement || "fixture"}`,
        "no visible change"
    ];

    return {
        ...payload,
        prompt: [
            normalizedPrompt,
            `The ${normalizedTargetElement || "fixture"} must be visibly replaced inside the masked area.`,
            `Do not leave the original ${normalizedTargetElement || "fixture"} unchanged.`,
            "Make a clear visible change while keeping the same mounting point, room scale, and surrounding geometry."
        ].filter(Boolean).join(" "),
        negativePrompt: Array.from(new Set([
            ...existingNegativePrompt.split(",").map((entry) => normalizeWhitespace(entry)).filter(Boolean),
            ...extraNegativeTerms
        ])).join(", "),
        promptStrength: typeof payload?.promptStrength === "number"
            ? Math.max(payload.promptStrength, 0.78)
            : 0.82
    };
}

function shouldAttemptImageEditNoOpRecovery(options, hasReferenceImage) {
    return Boolean(options?.enforceVisualChange && hasReferenceImage);
}

function buildNoOpRecoveryEditPrompt(prompt) {
    const normalizedPrompt = normalizeWhitespace(prompt);

    return [
        normalizedPrompt,
        "The requested modification must be clearly visible in the final image.",
        "Do not keep the original object, furniture, finish, or arrangement unchanged.",
        "Preserve the same camera angle, room geometry, and overall composition, but make the requested edit obvious at first glance.",
        "Maintain identical focal length, zoom level, field of view, and camera distance.",
        "If the requested change is subtle, exaggerate only the edited element enough so the change is unmistakable while the rest stays identical."
    ].filter(Boolean).join(" ");
}

async function runInpaintAcrossModels(replicate, modelIdentifiers, payload) {
    let lastError = null;
    let sensitiveError = null;

    for (const modelIdentifier of modelIdentifiers) {
        try {
            const inputBuildResult = buildInpaintInput(modelIdentifier, payload);
            const output = await runReplicateModel(replicate, modelIdentifier, inputBuildResult.input);

            return {
                output,
                modelIdentifier,
                referenceImageApplied: Boolean(inputBuildResult.referenceImageApplied),
                referenceImageField: inputBuildResult.referenceImageField || ""
            };
        } catch (error) {
            if (isReplicateSensitiveContentError(error) && !sensitiveError) {
                sensitiveError = error;
            }

            lastError = error;
        }
    }

    throw sensitiveError || lastError;
}

async function runReplicateModel(replicate, modelIdentifier, input) {
    if (process.env.REPLICATE_DISABLED === "true") {
        throw createHttpError(503, "Replicate calls are disabled (REPLICATE_DISABLED=true).");
    }

    return enqueueReplicatePrediction(async () => {
        let attempt = 0;
        const maxRetries = getReplicateMax429Retries();
        const requestTimeoutMs = getReplicateRequestTimeoutMs();

        while (true) {
            await waitForReplicatePredictionSlot();
            lastReplicatePredictionRequestAt = Date.now();

            try {
                return await Promise.race([
                    replicate.run(modelIdentifier, { input }),
                    new Promise((_, reject) => {
                        setTimeout(() => {
                            reject(createHttpError(
                                504,
                                `Le fournisseur d'image n'a pas retourne de resultat dans le delai imparti (${Math.round(requestTimeoutMs / 1000)} s). Réessaie avec une demande plus simple.`
                            ));
                        }, requestTimeoutMs);
                    })
                ]);
            } catch (error) {
                if (!isReplicateRateLimitError(error) || attempt >= maxRetries) {
                    throw normalizeReplicateRateLimitError(error);
                }

                const retryAfterSeconds = extractRetryAfterSeconds(error);
                const retryDelayMs = Math.max(
                    getReplicateMinRequestIntervalMs(),
                    (retryAfterSeconds || 0) * 1000
                );

                attempt += 1;
                await sleep(retryDelayMs);
            }
        }
    });
}

function parseDataUrl(value) {
    const match = String(value || "").match(/^data:([^;]+);base64,(.+)$/i);

    if (!match) {
        return null;
    }

    return {
        mediaType: match[1],
        data: match[2]
    };
}

async function fetchImageAsBase64(source) {
    const parsedDataUrl = parseDataUrl(source);

    if (parsedDataUrl) {
        return parsedDataUrl;
    }

    const response = await axios.get(source, {
        responseType: "arraybuffer",
        timeout: 30000
    });

    return {
        mediaType: response.headers["content-type"] || "image/jpeg",
        data: Buffer.from(response.data).toString("base64")
    };
}

async function fetchImageBuffer(source) {
    const parsedDataUrl = parseDataUrl(source);

    if (parsedDataUrl?.data) {
        return Buffer.from(parsedDataUrl.data, "base64");
    }

    if (Buffer.isBuffer(source)) {
        return source;
    }

    const response = await axios.get(source, {
        responseType: "arraybuffer",
        timeout: 30000
    });

    return Buffer.from(response.data);
}

async function buildComparableImageBuffer(source) {
    const imageBuffer = await fetchImageBuffer(source);
    const { data } = await sharp(imageBuffer)
        .rotate()
        .resize(192, 192, { fit: "fill" })
        .removeAlpha()
        .greyscale()
        .raw()
        .toBuffer({ resolveWithObject: true });

    return data;
}

async function computeNormalizedImageDifference(sourceImage, outputImage) {
    if (!sourceImage || !outputImage) {
        return null;
    }

    const [sourceBuffer, outputBuffer] = await Promise.all([
        buildComparableImageBuffer(sourceImage),
        buildComparableImageBuffer(outputImage)
    ]);
    const sampleLength = Math.min(sourceBuffer.length, outputBuffer.length);

    if (!sampleLength) {
        return null;
    }

    let totalDifference = 0;

    for (let index = 0; index < sampleLength; index += 1) {
        totalDifference += Math.abs(sourceBuffer[index] - outputBuffer[index]);
    }

    return totalDifference / (sampleLength * 255);
}

async function callOpenAIVisionJson({ modelIdentifier, prompt, imageSource }) {
    const response = await axios.post("https://api.openai.com/v1/chat/completions", {
        model: modelIdentifier,
        temperature: 0.1,
        max_tokens: 1800,
        response_format: { type: "json_object" },
        messages: [
            {
                role: "system",
                content: "You are a precise multimodal renovation analyst. You must return a valid JSON object only."
            },
            {
                role: "user",
                content: [
                    { type: "text", text: prompt },
                    {
                        type: "image_url",
                        image_url: {
                            url: imageSource,
                            detail: "high"
                        }
                    }
                ]
            }
        ]
    }, {
        headers: {
            Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
            "Content-Type": "application/json"
        },
        timeout: 120000
    });

    return String(response.data?.choices?.[0]?.message?.content || "").trim();
}

async function callGeminiVisionJson({ modelIdentifier, prompt, imageSource }) {
    const { mediaType, data } = await fetchImageAsBase64(imageSource);
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    const response = await axios.post(`https://generativelanguage.googleapis.com/v1beta/models/${modelIdentifier}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json"
        },
        contents: [
            {
                role: "user",
                parts: [
                    { text: prompt },
                    {
                        inline_data: {
                            mime_type: mediaType,
                            data
                        }
                    }
                ]
            }
        ]
    }, {
        headers: {
            "Content-Type": "application/json"
        },
        timeout: 120000
    });

    return String(response.data?.candidates?.[0]?.content?.parts?.map((part) => part?.text || "").join("") || "").trim();
}

async function callAnthropicVisionJson({ modelIdentifier, prompt, imageSource }) {
    const { mediaType, data } = await fetchImageAsBase64(imageSource);
    const response = await axios.post("https://api.anthropic.com/v1/messages", {
        model: modelIdentifier,
        max_tokens: 1800,
        temperature: 0.1,
        messages: [
            {
                role: "user",
                content: [
                    {
                        type: "image",
                        source: {
                            type: "base64",
                            media_type: mediaType,
                            data
                        }
                    },
                    {
                        type: "text",
                        text: `${prompt}\nReturn valid JSON only.`
                    }
                ]
            }
        ]
    }, {
        headers: {
            "x-api-key": process.env.ANTHROPIC_API_KEY,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json"
        },
        timeout: 120000
    });

    return String(response.data?.content?.map((item) => item?.text || "").join("") || "").trim();
}

function buildAIPricingContext(estimateDecisionContext, changedElements, materialBoard, roomKind) {
    const ctx = estimateDecisionContext || {};
    const propertyCtx = ctx.propertyContext || {};
    const signalCtx = ctx.analysisSignals || {};
    const microScopes = (ctx.matchedMicroScopes || []).map((s) => ({
        label: s.label,
        elements: s.requiredElements,
        labor: s.laborRange,
        material: s.materialRange,
        duration: s.durationDays
    }));
    const supplierBenchmarks = (ctx.supplierBenchmarks || []).slice(0, 12).map((b) => ({
        element: b.appliesToElements?.join(", ") || b.label,
        tier: b.qualityTier,
        range: b.observedPriceRange,
        unit: b.unitBasis
    }));
    const laborRates = (ctx.laborRateReference?.tradeRates || []).slice(0, 10).map((r) => ({
        trade: r.tradeId,
        hourly: r.billedHourlyRateRange,
        gross: r.grossHourlyWage
    }));
    const materialBaskets = (ctx.materialPriceBaskets || []).slice(0, 10).map((b) => ({
        elements: b.appliesToElements?.join(", "),
        tier: b.qualityTier,
        range: b.observedPriceRange,
        unit: b.unitBasis
    }));
    const contractorActuals = (ctx.contractorActualBenchmarks || []).slice(0, 8).map((a) => ({
        scope: a.scopeKey,
        estimated: a.estimatedRange,
        contracted: a.contractedAmount,
        invoiced: a.finalInvoiceAmount,
        region: a.region
    }));
    const realJobs = (ctx.approvedRealJobComparables || []).slice(0, 5).map((j) => ({
        label: j.label || j.scopeKey,
        elements: j.changedElements || j.requiredElements,
        totalRange: j.totalRange || j.estimatedRange,
        region: j.region
    }));
    const hiddenWork = (ctx.hiddenWorkTriggers || []).map((h) => ({
        risk: h.riskLabel,
        probability: h.probability,
        impact: h.impactRange
    }));
    const regional = ctx.regionalAdjustmentProfile ? {
        id: ctx.regionalAdjustmentProfile.id,
        notes: (ctx.regionalAdjustmentProfile.notes || []).slice(0, 3)
    } : null;
    const permits = (ctx.permitAndLogisticsRules || []).slice(0, 5).map((p) => ({
        label: p.label || p.ruleLabel,
        impact: p.costImpactRange || p.impactRange
    }));
    const materials = (materialBoard || []).slice(0, 12).map((m) => ({
        element: m.element,
        material: m.material || m.description,
        confidence: m.confidence
    }));
    const scenario = ctx.pricingScenario ? {
        key: ctx.pricingScenario.key,
        label: ctx.pricingScenario.label,
        summary: ctx.pricingScenario.summary
    } : null;

    return {
        roomKind,
        changedElements,
        scenario,
        region: String(propertyCtx.region || propertyCtx.city || ctx.regionalAdjustmentProfile?.region || "").trim() || null,
        resolvedRegion: ctx.pricingLocation?.resolvedRegion || String(propertyCtx.region || "").trim() || null,
        detectedMaterials: materials,
        plumbingScope: propertyCtx.plumbingScope || signalCtx.plumbingScope || "auto",
        electricalScope: propertyCtx.electricalScope || signalCtx.electricalScope || "auto",
        microScopes,
        supplierBenchmarks,
        laborRates,
        materialBaskets,
        contractorActuals,
        realJobs,
        hiddenWork,
        regional,
        permits
    };
}

function buildAIPricingPrompt(pricingContext) {
    // Determine which Canadian market we're estimating for
    const resolvedRegion = String(pricingContext.resolvedRegion || pricingContext.region || "").trim();
    const isQuebec = !resolvedRegion
        || /québec|quebec|montreal|montréal|laval|longueuil|gatineau|sherbrooke|saguenay|mauricie|outaouais|bas.saint.laurent|capitale.nationale/i.test(resolvedRegion);
    const marketLabel = resolvedRegion
        ? resolvedRegion
        : "Québec";
    const expertiseIntro = isQuebec
        ? "Tu es un estimateur de rénovation résidentielle expert au Québec."
        : `Tu es un estimateur de rénovation résidentielle expert au Canada, spécialisé dans le marché de ${marketLabel}.`;

    return [
        expertiseIntro,
        "On te fournit le contexte complet d'un projet de rénovation avec les éléments changés, les matériaux détectés visuellement, et des données de référence réelles (prix fournisseurs, taux de main-d'oeuvre, projets comparables, factures réelles).",
        "",
        "=== CONTEXTE DU PROJET ===",
        JSON.stringify(pricingContext, null, 2),
        "",
        "=== PORTÉE MÉCANIQUE ===",
        pricingContext.plumbingScope && pricingContext.plumbingScope !== "auto"
            ? `Plomberie spécifiée par le client: ${pricingContext.plumbingScope} (none=aucun travail, fixtures-only=appareils seulement, partial-relocation=déplacement partiel, full-relocation=refaire au complet avec déplacement).`
            : "Plomberie: auto (estimer selon les éléments changés détectés).",
        pricingContext.electricalScope && pricingContext.electricalScope !== "auto"
            ? `Électricité spécifiée par le client: ${pricingContext.electricalScope} (none=aucun travail, fixtures-only=luminaires/prises seulement, partial-relocation=ajout circuits/déplacements, full-relocation=refaire au complet panneau+circuits).`
            : "Électricité: auto (estimer selon les éléments changés détectés).",
        "IMPORTANT: quand plumbingScope ou electricalScope est spécifié (pas 'auto'), ajuste les lignes plomberie/électricité en conséquence. full-relocation implique un coût significativement plus élevé que fixtures-only.",
        "",
        "=== TA TÂCHE ===",
        "Produis une estimation détaillée ligne par ligne pour CE projet spécifique.",
        "Utilise les données de référence pour calibrer tes prix — ne devine pas.",
        "Si un micro-scope correspond exactement, utilise ses fourchettes comme ancrage.",
        "Si des factures réelles (contractorActuals) existent pour cette portée, pèse-les fortement.",
        "Si des prix fournisseurs (supplierBenchmarks) existent pour les matériaux détectés, utilise-les.",
        `Ajuste selon le marché régional ${marketLabel} si des données régionales sont fournies.`,
        "",
        "=== RÈGLES DE PRÉCISION ===",
        "- Chaque fourchette {low, high} doit être serrée: le ratio high/low ne doit pas dépasser 1.6.",
        "- Les montants sont en CAD, taxes exclues.",
        "- Sépare matériaux et main-d'oeuvre.",
        "- Pour chaque ligne, indique une courte justification basée sur les données fournies.",
        "- Si tu n'as pas assez de données pour un élément, élargis la fourchette mais indique-le dans la justification.",
        "- Inclus une provision pour travaux cachés si des risques sont identifiés.",
        "",
        "=== FORMAT DE RÉPONSE (JSON strict) ===",
        JSON.stringify({
            materialItems: [
                { label: "Armoires — mélamine shaker blanc", low: 8500, high: 12000, note: "Basé sur panier fournisseur économie + détection visuelle mélamine" }
            ],
            laborItems: [
                { label: "Installation armoires", low: 2800, high: 3600, note: "Taux horaire ébéniste 42-55$/h × 60-70h estimées" }
            ],
            hiddenWorkAllowance: { low: 400, high: 1200, note: "Valve d'arrêt + risque plomberie selon profil" },
            totalRange: { low: 11700, high: 16800 },
            confidence: "medium",
            confidenceNote: "Calibré sur 3 projets comparables et 2 factures réelles",
            methodology: "Ancré sur micro-portées catalogue + ajustement matériaux détectés visuellement"
        }),
        "",
        "Return valid JSON only."
    ].join("\n");
}

function validateAIPricingEstimate(aiEstimate, estimateDecisionContext) {
    if (!aiEstimate || !Array.isArray(aiEstimate.materialItems) || !Array.isArray(aiEstimate.laborItems)) {
        return null;
    }

    const materialTotal = aiEstimate.materialItems.reduce((sum, item) => sum + ((item.low || 0) + (item.high || 0)) / 2, 0);
    const laborTotal = aiEstimate.laborItems.reduce((sum, item) => sum + ((item.low || 0) + (item.high || 0)) / 2, 0);
    const aiMid = materialTotal + laborTotal + ((aiEstimate.hiddenWorkAllowance?.low || 0) + (aiEstimate.hiddenWorkAllowance?.high || 0)) / 2;

    if (aiMid <= 0 || aiMid > 500000) {
        return null;
    }

    const microScopes = estimateDecisionContext?.matchedMicroScopes || [];
    if (microScopes.length > 0) {
        const microScopeTotalLow = microScopes.reduce((sum, s) => sum + (s.laborRange?.low || 0) + (s.materialRange?.low || 0), 0);
        const microScopeTotalHigh = microScopes.reduce((sum, s) => sum + (s.laborRange?.high || 0) + (s.materialRange?.high || 0), 0);

        if (microScopeTotalLow > 0 && microScopeTotalHigh > 0) {
            const lowerBound = microScopeTotalLow * 0.4;
            const upperBound = microScopeTotalHigh * 3.0;

            if (aiMid < lowerBound || aiMid > upperBound) {
                console.warn(`AI pricing estimate mid ($${aiMid.toFixed(0)}) outside micro-scope bounds ($${lowerBound.toFixed(0)}-$${upperBound.toFixed(0)}), rejecting`);
                return null;
            }
        }
    }

    const validatedItems = (items) => items
        .filter((item) => typeof item.low === "number" && typeof item.high === "number" && item.low >= 0 && item.high >= item.low)
        .map((item) => ({
            label: String(item.label || "").slice(0, 120),
            low: Math.round(item.low),
            high: Math.round(item.high),
            note: String(item.note || "").slice(0, 200)
        }));

    return {
        materialItems: validatedItems(aiEstimate.materialItems),
        laborItems: validatedItems(aiEstimate.laborItems),
        hiddenWorkAllowance: aiEstimate.hiddenWorkAllowance && typeof aiEstimate.hiddenWorkAllowance.low === "number"
            ? { low: Math.round(aiEstimate.hiddenWorkAllowance.low), high: Math.round(aiEstimate.hiddenWorkAllowance.high), note: String(aiEstimate.hiddenWorkAllowance.note || "").slice(0, 200) }
            : null,
        totalRange: aiEstimate.totalRange && typeof aiEstimate.totalRange.low === "number"
            ? { low: Math.round(aiEstimate.totalRange.low), high: Math.round(aiEstimate.totalRange.high) }
            : { low: Math.round(materialTotal + laborTotal), high: Math.round((materialTotal + laborTotal) * 1.15) },
        confidence: ["high", "medium", "low"].includes(aiEstimate.confidence) ? aiEstimate.confidence : "medium",
        confidenceNote: String(aiEstimate.confidenceNote || "").slice(0, 300),
        methodology: String(aiEstimate.methodology || "").slice(0, 300),
        provider: "anthropic",
        modelIdentifier: getAnthropicVisionModelIdentifier()
    };
}

async function generateAIPricingEstimate({ estimateDecisionContext, changedElements, materialBoard, roomKind }) {
    if (!process.env.ANTHROPIC_API_KEY) {
        return null;
    }

    const pricingContext = buildAIPricingContext(estimateDecisionContext, changedElements, materialBoard, roomKind);
    const prompt = buildAIPricingPrompt(pricingContext);
    const modelIdentifier = getAnthropicVisionModelIdentifier();

    const response = await axios.post("https://api.anthropic.com/v1/messages", {
        model: modelIdentifier,
        max_tokens: 4096,
        temperature: 0.15,
        messages: [
            {
                role: "user",
                content: prompt
            }
        ]
    }, {
        headers: {
            "x-api-key": process.env.ANTHROPIC_API_KEY,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json"
        },
        timeout: 120000
    });

    const rawText = String(response.data?.content?.map((item) => item?.text || "").join("") || "").trim();
    const parsed = parseJsonObjectFromText(rawText);

    return validateAIPricingEstimate(parsed, estimateDecisionContext);
}

async function callClaudeJointComparison({ beforeImage, afterImage, beforeInventory, afterInventory, roomKind }) {
    const modelIdentifier = getAnthropicVisionModelIdentifier();
    const prompt = buildJointComparisonPrompt({ beforeInventory, afterInventory, roomKind });
    const beforeSource = beforeImage && typeof beforeImage === "object" ? beforeImage.source : beforeImage;
    const afterSource = afterImage && typeof afterImage === "object" ? afterImage.source : afterImage;
    const [beforeBase64, afterBase64] = await Promise.all([
        fetchImageAsBase64(beforeSource),
        fetchImageAsBase64(afterSource)
    ]);

    const response = await axios.post("https://api.anthropic.com/v1/messages", {
        model: modelIdentifier,
        max_tokens: 4096,
        temperature: 0.1,
        messages: [
            {
                role: "user",
                content: [
                    {
                        type: "image",
                        source: {
                            type: "base64",
                            media_type: beforeBase64.mediaType,
                            data: beforeBase64.data
                        }
                    },
                    {
                        type: "image",
                        source: {
                            type: "base64",
                            media_type: afterBase64.mediaType,
                            data: afterBase64.data
                        }
                    },
                    {
                        type: "text",
                        text: prompt
                    }
                ]
            }
        ]
    }, {
        headers: {
            "x-api-key": process.env.ANTHROPIC_API_KEY,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json"
        },
        timeout: 180000
    });

    const rawText = String(response.data?.content?.map((item) => item?.text || "").join("") || "").trim();
    const parsed = parseJsonObjectFromText(rawText);

    if (!parsed || !Array.isArray(parsed.comparisons)) {
        throw new Error("Claude joint comparison returned invalid JSON structure");
    }

    if (!parsed.architectureDrift) {
        parsed.architectureDrift = {
            detected: false,
            severity: "none",
            score: 0,
            retryRecommended: false,
            changedSignals: [],
            comparisons: [],
            summary: "Aucune dérive architecturale détectée."
        };
    }

    if (!Array.isArray(parsed.changedElements)) {
        parsed.changedElements = parsed.comparisons
            .filter((entry) => entry.changed)
            .map((entry) => entry.element);
    }

    return parsed;
}

async function callReplicateVisionJson({ replicate, modelIdentifier, prompt, imageSource }) {
    const output = await runReplicateModel(replicate, modelIdentifier, {
        image: imageSource,
        prompt,
        max_tokens: 1800,
        temperature: 0.1
    });

    return extractTextOutput(output);
}

async function requestVisionJsonAcrossProviders({ payload, prompt, taskKind = "default" }) {
    const providerCandidates = getVisionProviderCandidatesForTask(taskKind);
    let lastError = null;
    let replicate = null;

    for (const provider of providerCandidates) {
        const modelIdentifier = getVisionAnalysisModelIdentifier(provider);
        const MAX_RETRIES = 2;

        for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
            const needsGeminiSlot = provider === "gemini";
            if (needsGeminiSlot) await acquireGeminiSlot();

            try {
                let rawText = "";

                if (provider === "openai") {
                    rawText = await callOpenAIVisionJson({ modelIdentifier, prompt, imageSource: payload.image.source });
                } else if (provider === "gemini") {
                    rawText = await callGeminiVisionJson({ modelIdentifier, prompt, imageSource: payload.image.source });
                } else if (provider === "anthropic") {
                    rawText = await callAnthropicVisionJson({ modelIdentifier, prompt, imageSource: payload.image.source });
                } else {
                    if (!replicate) {
                        replicate = await createReplicateClient();
                    }

                    rawText = await callReplicateVisionJson({ replicate, modelIdentifier, prompt, imageSource: payload.image.source });
                }

                return {
                    provider,
                    modelIdentifier,
                    rawText,
                    rawJson: parseJsonObjectFromText(rawText)
                };
            } catch (error) {
                lastError = error;
                const retryableStatus = error?.status || error?.statusCode || 0;
                const isRetryable = retryableStatus === 429 || retryableStatus === 503
                    || (typeof error?.message === "string" && (error.message.includes("429") || error.message.includes("503")));

                if (isRetryable && attempt < MAX_RETRIES) {
                    const backoffMs = (attempt + 1) * 3000 + Math.random() * 1000;
                    console.warn(`Vision provider ${provider} returned ${retryableStatus || "error"}, retrying in ${Math.round(backoffMs)}ms (attempt ${attempt + 1}/${MAX_RETRIES})...`);
                    await new Promise((resolve) => setTimeout(resolve, backoffMs));
                    continue;
                }

                break;
            } finally {
                if (needsGeminiSlot) releaseGeminiSlot();
            }
        }

        if (providerCandidates.indexOf(provider) !== providerCandidates.length - 1) {
            console.warn(`Vision provider ${provider} failed, trying next provider:`, lastError?.message || lastError);
        }
    }

    throw lastError || createHttpError(502, "Aucun fournisseur d'analyse visuelle n'a retourne de resultat exploitable.");
}

async function requestStructuredVisionAnalysis({ payload, analysisKind, prompt, taskKind = "room-understanding" }) {
    const visionResult = await requestVisionJsonAcrossProviders({ payload, prompt, taskKind });
    const { provider, modelIdentifier, rawText, rawJson } = visionResult;

    const normalizedResult = applyBusinessValidationLayer(
        normalizeStructuredVisionResult(rawText, payload, analysisKind),
        payload,
        analysisKind
    );

    return {
        provider,
        modelIdentifier,
        rawText,
        normalizedResult,
        validation: normalizedResult.validation || null,
        rawJson
    };
}

async function requestStructuredVisionPrecisionAudit({ payload, analysisKind, baseResult, taskKind = "room-understanding" }) {
    const prompt = buildStructuredPrecisionAuditPrompt(payload, baseResult);
    return requestStructuredVisionAnalysis({
        payload,
        analysisKind: `${analysisKind}-precision-audit`,
        prompt,
        taskKind
    });
}

async function requestStructuredProductReferenceAnalysis({ payload, prompt, taskKind = "product-reference" }) {
    const visionResult = await requestVisionJsonAcrossProviders({ payload, prompt, taskKind });
    const { provider, modelIdentifier, rawText, rawJson } = visionResult;

    return {
        provider,
        modelIdentifier,
        rawText,
        rawJson,
        normalizedResult: normalizeStructuredProductReferenceResult(rawText, payload)
    };
}

function buildProductReferenceSummary(productReference) {
    return [
        productReference.appearanceSignature,
        productReference.summary,
        productReference.material ? `materiau ${productReference.material}` : "",
        productReference.finish ? `fini ${productReference.finish}` : "",
        productReference.dominantColor ? `couleur ${productReference.dominantColor}` : "",
        productReference.style ? `style ${productReference.style}` : "",
        productReference.shape ? `forme ${productReference.shape}` : "",
        productReference.pattern ? `motif ${productReference.pattern}` : ""
    ].filter(Boolean).join(", ");
}

function buildProductReferenceReplacementInstruction(productReference) {
    if (productReference.replacementInstruction) {
        return productReference.replacementInstruction;
    }

    const targetElementLabel = String(productReference.targetElement || "element").toLowerCase();
    const normalizedTargetElement = String(productReference.targetElement || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
    const requiresInstalledSurface = ["dosseret", "tuiles murales", "plancher", "comptoirs", "comptoir lavabo"].includes(normalizedTargetElement);
    const referenceDescriptor = buildProductReferenceSummary(productReference)
        || productReference.productTitle
        || productReference.category
        || "the analyzed product";
    const installationDescriptor = [
        productReference.mountingStyle ? `with ${productReference.mountingStyle}` : "",
        productReference.patternScale ? `at ${productReference.patternScale}` : "",
        productReference.edgeProfile ? `and ${productReference.edgeProfile}` : "",
        productReference.surfaceVariation ? `showing ${productReference.surfaceVariation}` : ""
    ].filter(Boolean).join(" ");

    return [
        `replace the current ${targetElementLabel} with ${referenceDescriptor}`,
        requiresInstalledSurface
            ? `fully cover the existing ${targetElementLabel} area with the installed product finish instead of removing it or leaving bare wall`
            : `keep the ${targetElementLabel} visibly present after the edit`,
        installationDescriptor ? `preserve this installed look: ${installationDescriptor}` : "",
        "match the analyzed reference as closely as possible in silhouette, material, color, finish, scale, and style",
        "stay photorealistic and keep every unchanged surrounding element identical"
    ].join(", ");
}

function finalizeProductReference(productReference, payload, metadata = {}) {
    const warnings = Array.isArray(productReference.warnings) ? [...productReference.warnings] : [];
    const fallbackAppearance = inferProductReferenceFallbackAppearance(productReference, payload, metadata);

    if (!warnings.some((entry) => String(entry).toLowerCase().includes("exact"))) {
        warnings.push("L'image aide a viser le meme look produit, mais pas a garantir le SKU exact sans validation marchande.");
    }

    const finalizedProductReference = {
        ...productReference,
        productTitle: productReference.productTitle || metadata.productTitle || metadata.pageTitle || "Reference produit analysee",
        merchantName: productReference.merchantName || metadata.merchantName || "",
        brand: productReference.brand || metadata.brandName || "",
        sourceUrl: metadata.sourceUrl || payload.productUrl || "",
        sourceImage: payload.image?.source || metadata.imageSource || "",
        sourceImageCandidates: Array.isArray(metadata.imageCandidates) ? metadata.imageCandidates : [],
        sourceMode: payload.productUrl ? "url" : (payload.productHtml ? "html" : "image"),
        sourceTitle: metadata.pageTitle || metadata.productTitle || "",
        description: metadata.description || "",
        price: metadata.price || "",
        priceCurrency: metadata.priceCurrency || "",
        packagePrice: Number(metadata.packagePrice || 0) || 0,
        coverageSqFtPerUnit: Number(metadata.coverageSqFtPerUnit || 0) || 0,
        derivedPricePerSqFt: Number(metadata.derivedPricePerSqFt || 0) || 0,
        pricingUnit: metadata.pricingUnit || "",
        pricingSourceText: metadata.pricingSourceText || "",
        availability: metadata.availability || "",
        authorName: metadata.authorName || "",
        targetElement: productReference.targetElement || payload.preferredTargetElement || getDefaultTargetElementForRoomKind(payload.roomKind),
        summary: productReference.summary || metadata.productTitle || productReference.category || "produit de reference a reproduire visuellement",
        material: productReference.material || fallbackAppearance.material,
        finish: productReference.finish || fallbackAppearance.finish,
        dominantColor: productReference.dominantColor || fallbackAppearance.dominantColor,
        appearanceSignature: productReference.appearanceSignature || fallbackAppearance.appearanceSignature || "",
        silhouette: productReference.silhouette || "",
        finishReflectance: productReference.finishReflectance || "",
        patternScale: productReference.patternScale || "",
        surfaceVariation: productReference.surfaceVariation || "",
        edgeProfile: productReference.edgeProfile || "",
        mountingStyle: productReference.mountingStyle || "",
        avoidTraits: Array.isArray(productReference.avoidTraits) ? productReference.avoidTraits : [],
        confidence: productReference.confidence || "medium",
        warnings
    };

    return {
        ...finalizedProductReference,
        replacementInstruction: buildProductReferenceReplacementInstruction(finalizedProductReference),
        exactMatchDisclaimer: "Reference stylistique forte, pas garantie d'identite SKU sans verification du marchand."
    };
}

function buildVisionInput(modelIdentifier, payload) {
    const normalizedRoomKind = normalizeEstimateRoomKind(payload.roomKind);
    const roomFamily = getEstimateRoomFamily(normalizedRoomKind);
    const roomLabel = formatEstimateRoomKind(normalizedRoomKind, "en");
    const roomSpecificRules = roomFamily === "bathroom"
        ? [
            "Use bathroom vocabulary only for clearly visible bathroom fixtures.",
            "Do not infer hidden shower, bath, vanity, toilet, or decorative accessories if they are not visible.",
            "Ignore decor, small accessories, movable furniture, and styling objects that are not part of the renovation scope."
        ]
        : roomFamily === "kitchen"
            ? [
            "If the visible fixed program is a kitchenette or kitchen, classify the room as cuisine or cuisinette even if it may have been a former bathroom.",
            "Use kitchen vocabulary only: cabinets or armoires, countertop or comptoir, kitchen sink or evier, faucet or robinetterie, backsplash or dosseret.",
            "Never relabel kitchen cabinets as meuble lavabo or vanity, and never relabel a kitchen sink as lavabo unless a true bathroom basin is clearly visible.",
            "Do not invent a shower, bath, or toilet when they are not visible.",
            "Ignore appliances, movable furniture, dining tables, chairs, decorations, accessories, food, and styling props.",
            "When visible, prefer precise material descriptions such as quartz blanc a veinage leger, evier simple en inox, robinetterie inox moderne, tuile murale hexagonale blanche, tuile de sol 24x24 ton de gris, 2 encastres au plafond.",
            "Do not default a white smooth countertop to stratifie. If the counter reads as a stone-like slab with subtle veining, a straight or eased edge, a thicker profile, a waterfall return, or an undermount sink, describe it as quartz blanc or surface minerale.",
            "Use stratifie only when a postformed rounded edge, integrated backsplash, printed sheet pattern, laminate seam, or ABS edge is visible."
        ]
            : roomFamily === "laundry"
                ? [
                    "Treat the room as a laundry or utility zone and focus on washer or dryer hookups, utility sink, storage, floor, wall, and lighting evidence.",
                    "Use laundry vocabulary only when clearly visible: laveuse, secheuse, evier utilitaire, rangement, comptoirs, plancher, eclairage.",
                    "Do not relabel a utility sink as lavabo unless a true bathroom vanity is visible, and do not invent kitchen cabinetry or a shower program."
                ]
                : roomFamily === "basement"
                    ? [
                        "Treat the room as a basement or lower-level room and focus on shell condition, floor, walls, ceiling, openings, lighting, and storage evidence.",
                        "Use basement vocabulary when relevant: murs, plafond, plancher, fenetres, portes, rangement, eclairage, escalier.",
                        "Do not invent kitchen or bathroom fixtures unless they are clearly visible in the current image."
                    ]
                    : [
                        "Treat the room as a dry room and focus on walls, floor, ceiling, doors, windows, storage, and lighting evidence.",
                        "Use dry-room vocabulary when relevant: murs, plafond, plancher, fenetres, portes, rangement, eclairage.",
                        "Do not invent kitchen or bathroom fixtures unless they are clearly visible in the current image."
                    ];
    const prompt = [
        `Analyze this ${roomLabel} photo for renovation planning.`,
        "Describe only what is visibly present in the fixed built elements.",
        "Do not infer hidden elements, and do not let a former room use override the currently visible built program.",
        ...roomSpecificRules,
        "Identify the room type, layout shape, main fixed elements, openings, cabinetry or vanity when truly visible, counters, sink, shower or bath if visible, wall finishes, floor finishes, lighting, and the camera viewpoint.",
        "Then list the most logical editable zones for an inpainting renovation request.",
        "Write a concise answer in French with exactly these short labeled sections on separate lines: Type de piece, Elements fixes visibles, Materiaux et finis visibles, Elements absents ou exclus, Zones modifiables.",
        payload.note ? `Contexte utilisateur prioritaire si compatible avec l'image visible: ${payload.note}.` : ""
    ].filter(Boolean).join(" ");

    if (typeof modelIdentifier === "string" && modelIdentifier.includes("llama-3.2-11b-vision")) {
        return {
            image: payload.image.source,
            prompt,
            temperature: 0.2,
            max_tokens: 500
        };
    }

    return {
        image: payload.image.source,
        prompt,
        max_tokens: 500,
        temperature: 0.2
    };
}

function normalizeLocalizationConfidence(value) {
    const normalizedValue = String(value || "").trim().toLowerCase();

    if (["high", "fort", "eleve", "élevé"].includes(normalizedValue)) {
        return "high";
    }

    if (["low", "faible"].includes(normalizedValue)) {
        return "low";
    }

    return "medium";
}

function clampNormalizedValue(value) {
    const numericValue = Number(value);

    if (!Number.isFinite(numericValue)) {
        return null;
    }

    return Math.min(1, Math.max(0, numericValue));
}

function normalizeLocalizationBox(rawBox, options = {}) {
    if (!rawBox || typeof rawBox !== "object") {
        return null;
    }

    const maximumWidth = Number.isFinite(Number(options.maxWidth)) ? Number(options.maxWidth) : 0.7;
    const maximumHeight = Number.isFinite(Number(options.maxHeight)) ? Number(options.maxHeight) : 0.8;

    const x = clampNormalizedValue(rawBox.x ?? rawBox.left ?? rawBox.x1 ?? rawBox.minX);
    const y = clampNormalizedValue(rawBox.y ?? rawBox.top ?? rawBox.y1 ?? rawBox.minY);
    const width = clampNormalizedValue(rawBox.width);
    const height = clampNormalizedValue(rawBox.height);
    const right = clampNormalizedValue(rawBox.right ?? rawBox.x2 ?? rawBox.maxX);
    const bottom = clampNormalizedValue(rawBox.bottom ?? rawBox.y2 ?? rawBox.maxY);

    let resolvedWidth = width;
    let resolvedHeight = height;

    if ((resolvedWidth === null || resolvedHeight === null) && x !== null && y !== null && right !== null && bottom !== null) {
        resolvedWidth = Math.max(0, right - x);
        resolvedHeight = Math.max(0, bottom - y);
    }

    if (x === null || y === null || resolvedWidth === null || resolvedHeight === null) {
        return null;
    }

    if (resolvedWidth <= 0.01 || resolvedHeight <= 0.01 || resolvedWidth > maximumWidth || resolvedHeight > maximumHeight) {
        return null;
    }

    return {
        x,
        y,
        width: Math.min(resolvedWidth, 1 - x),
        height: Math.min(resolvedHeight, 1 - y)
    };
}

function normalizeLocalizationAnchor(rawAnchor, box) {
    if (rawAnchor && typeof rawAnchor === "object") {
        const x = clampNormalizedValue(rawAnchor.x);
        const y = clampNormalizedValue(rawAnchor.y);

        if (x !== null && y !== null) {
            return { x, y };
        }
    }

    if (!box) {
        return null;
    }

    return {
        x: box.x + (box.width / 2),
        y: Math.min(1, box.y + box.height)
    };
}

function normalizeTargetLocalizationElement(targetElement = "") {
    return String(targetElement || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function isKitchenBacksplashLocalizationTarget(targetElement = "", roomKind = "") {
    const normalizedTargetElement = normalizeTargetLocalizationElement(targetElement);
    const normalizedRoomKind = String(roomKind || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();

    if (normalizedTargetElement === "dosseret") {
        return true;
    }

    return normalizedTargetElement === "tuiles murales"
        && (normalizedRoomKind === "kitchen" || normalizedRoomKind === "laundry");
}

function isFloorLocalizationTarget(targetElement = "") {
    const normalizedTargetElement = normalizeTargetLocalizationElement(targetElement);
    return normalizedTargetElement === "plancher" || normalizedTargetElement === "tuiles de sol";
}

function buildTargetLocalizationPrompt(payload, options = {}) {
    const targetElement = String(payload.targetElement || "element").trim();
    const normalizedTargetElement = normalizeTargetLocalizationElement(targetElement);
    const roomLabel = formatEstimateRoomKind(payload.roomKind, "en");
    const isFaucetTarget = normalizedTargetElement === "robinetterie";
    const isKitchenBacksplashTarget = isKitchenBacksplashLocalizationTarget(normalizedTargetElement, payload.roomKind);
    const isFloorTarget = isFloorLocalizationTarget(normalizedTargetElement);
    const useBacksplashRetryPrompt = Boolean(options?.backsplashRetry);
    const useFloorRetryPrompt = Boolean(options?.floorRetry);
    const productReferenceHints = payload.productReference
        ? [
            payload.productReference.summary,
            payload.productReference.appearanceSignature,
            payload.productReference.finish,
            payload.productReference.material,
            payload.productReference.shape,
            payload.productReference.silhouette
        ].filter(Boolean).join(", ")
        : "";

    return [
        `You are localizing one installed renovation target in a ${roomLabel} source photo. Return strict JSON only.`,
        `Target element to localize: ${targetElement}.`,
        isFaucetTarget
            ? "For Robinetterie, localize only the real faucet already installed at the sink or plumbing point. Ignore dining tables, movable furniture, decor, empty countertop, ceiling fixtures, hanging lights, and any large foreground object."
            : isKitchenBacksplashTarget
                ? "For Dosseret, localize only the installed backsplash or finished wall surface already visible behind the countertop, sink, or cooktop. In kitchen and laundry photos, prioritize the horizontal band directly above the countertop and directly below upper cabinets, shelves, or the range hood. Ignore adjacent blank painted wall, breakfast-nook wall, dining wall, and any general wall area that is not the real backsplash run."
                : isFloorTarget
                    ? "For Plancher, localize only the installed visible floor surface already present in the room. Prioritize the walkable floor plane in the lower foreground and mid-foreground, following the same tile or flooring field between cabinets, vanity, tub, shower glass, or appliances."
            : "Localize only the installed target already visible in the room.",
        isFaucetTarget
            ? "anchorPoint must be the faucet base or mounting point where it meets the sink or countertop, not the top arch."
            : isKitchenBacksplashTarget
                ? "anchorPoint must be near the visual center of the editable backsplash area, not on the countertop edge, cabinet faces, hood body, or empty wall above the cabinets."
                : isFloorTarget
                    ? "anchorPoint must be near the visual center of the editable floor field, not on cabinet toe-kicks, vanity faces, bath mats, rugs, baseboards, or walls."
            : "anchorPoint must be near the installed base of the target.",
        isFaucetTarget
            ? "First identify the sink basin that the faucet is attached to. The faucet must be immediately adjacent to that sink basin and mounted on the same counter or sink deck. If a faucet-like object is not clearly attached to a sink basin, return found=false."
            : "",
        isKitchenBacksplashTarget
            ? "Treat outlets, switches, and short cabinet interruptions as part of the same backsplash run when they sit inside the visible wall finish band. Do not reject the target only because accessories interrupt the tile pattern."
            : "",
        isFloorTarget
            ? "Treat grout joints, perspective distortion, shadows, thresholds, and fixture cutouts as part of the same floor run when they still belong to the visible floor surface. Do not reject the target only because the floor is partially occluded by furniture or fixtures."
            : "",
        useBacksplashRetryPrompt
            ? "Retry mode: if several wall zones are visible, pick the backsplash run that shares the countertop line and sits under the cabinet undersides. Favor the main editable strip even when its finish is subtle, reflective, or partially occluded."
            : "",
        useFloorRetryPrompt
            ? "Retry mode: if several candidate planes are visible, choose the dominant lower floor plane that recedes into the room from the bottom edge of the image. Favor the contiguous tile or flooring field over isolated rugs, mats, baseboards, shower curbs, tub aprons, toe-kicks, or wall faces."
            : "",
        productReferenceHints ? `Reference look hint: ${productReferenceHints}. Use this only to disambiguate style, never to invent a second object.` : "",
        payload.note ? `User note: ${payload.note}` : "",
        "Return exactly this JSON shape:",
        JSON.stringify({
            found: true,
            confidence: "high|medium|low",
            reasoning: "short sentence",
            boundingBox: { x: 0.48, y: 0.22, width: 0.08, height: 0.24 },
            anchorPoint: { x: 0.52, y: 0.46 },
            referenceSinkBox: { x: 0.46, y: 0.42, width: 0.15, height: 0.1 },
            notFoundReason: ""
        }),
        "Coordinates must be normalized from 0 to 1 relative to the full image.",
        isFaucetTarget
            ? "The boundingBox must tightly cover the installed faucet only. Never include the dining table, chairs, floor, backsplash, sink cabinet, wall, or empty foreground area outside the faucet footprint. The faucet box must stay small relative to the image and close to the sink basin."
            : isKitchenBacksplashTarget
                ? "The boundingBox must cover only the visible backsplash footprint. Follow the full editable wall-finish run that belongs to the same installed surface, but exclude countertop slab thickness, sink basin, faucet, cabinet faces, hood body, decor, and empty wall above the cabinets. The box should usually be much wider than tall."
                : isFloorTarget
                    ? "The boundingBox must cover only the visible editable floor surface. Exclude vanity or cabinet faces, tub aprons, shower walls, baseboards, rugs, mats, loose objects, and wall areas. The box should usually sit low in the image and often be wider than tall."
            : "Keep the boundingBox tight around the target only.",
        isKitchenBacksplashTarget
            ? "If upper cabinets or a hood are present, the backsplash usually sits immediately below them and above the countertop. If that finished band is visibly present, prefer found=true with the best approximate box instead of returning not found."
            : "",
        isFloorTarget
            ? "If a readable floor field is visible anywhere in the lower half of the photo, prefer found=true with the best approximate box instead of returning not found."
            : "",
        "If the target cannot be localized confidently, set found to false and explain briefly in notFoundReason."
    ].filter(Boolean).join(" ");
}

function getTargetLocalizationPromptAttempts(payload) {
    const prompts = [buildTargetLocalizationPrompt(payload)];

    if (isKitchenBacksplashLocalizationTarget(payload?.targetElement, payload?.roomKind)) {
        prompts.push(buildTargetLocalizationPrompt(payload, { backsplashRetry: true }));
    }

    if (isFloorLocalizationTarget(payload?.targetElement)) {
        prompts.push(buildTargetLocalizationPrompt(payload, { floorRetry: true }));
    }

    return prompts;
}

function isPointInsideExpandedBox(point, box, marginX = 0, marginY = 0) {
    if (!point || !box) {
        return false;
    }

    return point.x >= (box.x - marginX)
        && point.x <= (box.x + box.width + marginX)
        && point.y >= (box.y - marginY)
        && point.y <= (box.y + box.height + marginY);
}

function validateFaucetLocalization(localization, parsedValue, payload) {
    const box = localization?.box;
    const anchorPoint = localization?.anchorPoint;

    if (!box || !anchorPoint) {
        return {
            ...localization,
            found: false,
            notFoundReason: localization?.notFoundReason || `Impossible de localiser ${String(payload.targetElement || "la cible").toLowerCase()} automatiquement dans la photo.`
        };
    }

    const sinkBox = normalizeLocalizationBox(parsedValue?.referenceSinkBox || parsedValue?.sinkBox || parsedValue?.sinkBoundingBox || null);
    const boxArea = box.width * box.height;
    const boxAspectRatio = box.height / Math.max(box.width, 0.0001);
    const anchorNearBottom = anchorPoint.y >= (box.y + (box.height * 0.45));
    const plausibleSize = box.width <= 0.14 && box.height <= 0.28 && boxArea <= 0.022;
    const plausibleShape = boxAspectRatio >= 1 && boxAspectRatio <= 4.8;
    const plausibleVerticalRegion = payload?.roomKind === "bathroom"
        ? anchorPoint.y <= 0.82
        : anchorPoint.y <= 0.72;
    const sinkAdjacency = sinkBox
        ? isPointInsideExpandedBox(anchorPoint, sinkBox, 0.08, 0.06)
        : true;

    if (localization.confidence === "low" || !anchorNearBottom || !plausibleSize || !plausibleShape || !plausibleVerticalRegion || !sinkAdjacency) {
        return {
            ...localization,
            found: false,
            sinkBox,
            notFoundReason: `Le détecteur a trouvé une cible de robinetterie non fiable ou hors du lavabo/évier visible. Réessaie avec une photo plus centrée sur l'évier.`
        };
    }

    return {
        ...localization,
        sinkBox
    };
}

function validateFloorLocalization(localization, payload) {
    const box = localization?.box;
    const anchorPoint = localization?.anchorPoint;
    const isBathroom = payload?.roomKind === "bathroom";

    if (!box || !anchorPoint) {
        return {
            ...localization,
            found: false,
            notFoundReason: localization?.notFoundReason || `Impossible de localiser ${String(payload.targetElement || "la cible").toLowerCase()} automatiquement dans la photo.`
        };
    }

    const boxArea = box.width * box.height;
    const boxAspectRatio = box.width / Math.max(box.height, 0.0001);
    const bottomEdge = box.y + box.height;
    const anchorInsideBox = isPointInsideExpandedBox(anchorPoint, box, 0.03, 0.02);
    const anchorNearLowerHalf = anchorPoint.y >= Math.max(box.y + (box.height * 0.28), isBathroom ? 0.52 : 0.48);
    const plausibleWidth = box.width >= (isBathroom ? 0.18 : 0.24) && box.width <= 0.96;
    const plausibleHeight = box.height >= 0.12 && box.height <= (isBathroom ? 0.52 : 0.44);
    const plausibleArea = boxArea >= (isBathroom ? 0.045 : 0.055) && boxArea <= 0.48;
    const plausibleShape = boxAspectRatio >= (isBathroom ? 0.75 : 1);
    const plausibleVerticalRegion = box.y <= 0.82 && bottomEdge >= (isBathroom ? 0.58 : 0.62) && anchorPoint.y <= 0.96;

    if (localization.confidence === "low" || !anchorInsideBox || !anchorNearLowerHalf || !plausibleWidth || !plausibleHeight || !plausibleArea || !plausibleShape || !plausibleVerticalRegion) {
        return {
            ...localization,
            found: false,
            notFoundReason: "Le détecteur a trouvé une zone de plancher non fiable ou trop large. Réessaie avec une photo montrant mieux le sol visible à modifier."
        };
    }

    return localization;
}

function validateBacksplashLocalization(localization, payload) {
    const box = localization?.box;
    const anchorPoint = localization?.anchorPoint;

    if (!box || !anchorPoint) {
        return {
            ...localization,
            found: false,
            notFoundReason: localization?.notFoundReason || `Impossible de localiser ${String(payload.targetElement || "la cible").toLowerCase()} automatiquement dans la photo.`
        };
    }

    const boxArea = box.width * box.height;
    const boxAspectRatio = box.width / Math.max(box.height, 0.0001);
    const bottomEdge = box.y + box.height;
    const anchorInsideBox = isPointInsideExpandedBox(anchorPoint, box, 0.025, 0.025);
    const anchorNearMiddleBand = anchorPoint.y >= (box.y + (box.height * 0.18))
        && anchorPoint.y <= (box.y + (box.height * 0.82));
    const plausibleWidth = box.width >= 0.08 && box.width <= 0.84;
    const plausibleHeight = box.height >= 0.04 && box.height <= 0.24;
    const plausibleArea = boxArea >= 0.01 && boxArea <= 0.16;
    const plausibleShape = boxAspectRatio >= 1.2 && boxAspectRatio <= 10;
    const plausibleVerticalRegion = box.y <= 0.72 && bottomEdge >= 0.16 && bottomEdge <= 0.76 && anchorPoint.y <= 0.72;

    if (localization.confidence === "low" || !anchorInsideBox || !anchorNearMiddleBand || !plausibleWidth || !plausibleHeight || !plausibleArea || !plausibleShape || !plausibleVerticalRegion) {
        return {
            ...localization,
            found: false,
            notFoundReason: "Le détecteur a trouvé une zone de dosseret non fiable ou trop large. Réessaie avec une photo plus centrée sur le comptoir et le dosseret visibles."
        };
    }

    return localization;
}

function normalizeTargetLocalizationResult(rawValue, payload) {
    const parsedValue = parseJsonObjectFromText(rawValue) || {};
    const normalizedTargetElement = String(payload?.targetElement || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
    const box = normalizeLocalizationBox(
        parsedValue.boundingBox || parsedValue.box || parsedValue.bbox || null,
        normalizedTargetElement === "plancher" || normalizedTargetElement === "tuiles de sol"
            ? { maxWidth: 0.96, maxHeight: 0.72 }
            : undefined
    );
    const anchorPoint = normalizeLocalizationAnchor(parsedValue.anchorPoint || parsedValue.mountPoint || parsedValue.basePoint || null, box);

    const localization = {
        targetElement: payload.targetElement,
        found: Boolean(box && anchorPoint && parsedValue.found !== false),
        confidence: normalizeLocalizationConfidence(parsedValue.confidence),
        reasoning: String(parsedValue.reasoning || parsedValue.summary || "").trim(),
        box,
        anchorPoint,
        notFoundReason: String(parsedValue.notFoundReason || parsedValue.reasonNotFound || "").trim()
    };

    if (normalizedTargetElement === "robinetterie") {
        return validateFaucetLocalization(localization, parsedValue, payload);
    }

    if (normalizedTargetElement === "plancher" || normalizedTargetElement === "tuiles de sol") {
        return validateFloorLocalization(localization, payload);
    }

    if (isKitchenBacksplashLocalizationTarget(normalizedTargetElement, payload?.roomKind)) {
        return validateBacksplashLocalization(localization, payload);
    }

    return localization;
}

async function requestRawVisionJson({ payload, prompt }) {
    return requestVisionJsonAcrossProviders({ payload, prompt });
}

function getMaterialBoardTrackedElements(roomKind) {
    const roomFamily = getEstimateRoomFamily(roomKind);

    if (roomFamily === "bathroom") {
        return ["Meuble lavabo", "Lavabo", "Comptoir lavabo", "Miroir", "Pharmacie", "Douche", "Bain", "Toilettes", "Robinetterie", "Éclairage", "Tuiles murales", "Plancher"];
    }

    if (roomFamily === "laundry") {
        return ["Armoires", "Comptoirs", "Dosseret", "Évier utilitaire", "Robinetterie", "Laveuse", "Sécheuse", "Rangement", "Éclairage", "Plancher"];
    }

    if (roomFamily === "basement") {
        return ["Murs", "Plafond", "Plancher", "Fenêtres", "Portes", "Rangement", "Éclairage", "Escalier"];
    }

    if (isDryRoomKind(roomKind)) {
        return ["Murs", "Plafond", "Plancher", "Fenêtres", "Portes", "Rangement", "Éclairage"];
    }

    return ["Armoires", "Comptoirs", "Dosseret", "Évier", "Robinetterie", "Éclairage", "Plancher"];
}

function getComparisonTrackedElements(roomKind) {
    const roomFamily = getEstimateRoomFamily(roomKind);

    if (roomFamily === "bathroom") {
        return ["Meuble lavabo", "Lavabo", "Comptoir lavabo", "Miroir", "Pharmacie", "Douche", "Bain", "Toilettes", "Robinetterie", "Éclairage", "Tuiles murales", "Plancher"];
    }

    if (roomFamily === "laundry") {
        return ["Armoires", "Comptoirs", "Dosseret", "Évier utilitaire", "Robinetterie", "Laveuse", "Sécheuse", "Rangement", "Éclairage", "Plancher"];
    }

    if (roomFamily === "basement") {
        return ["Murs", "Plafond", "Plancher", "Fenêtres", "Portes", "Rangement", "Éclairage", "Escalier"];
    }

    if (isDryRoomKind(roomKind)) {
        return ["Murs", "Plafond", "Plancher", "Fenêtres", "Portes", "Rangement", "Éclairage"];
    }

    return ["Armoires", "Comptoirs", "Dosseret", "Évier", "Cuisinière / Plaque", "Réfrigérateur", "Poignées", "Éclairage", "Plancher"];
}

function getAllComparisonTrackedElements() {
    return Array.from(new Set([
        ...getComparisonTrackedElements("bathroom"),
        ...getComparisonTrackedElements("kitchen"),
        ...getComparisonTrackedElements("laundry"),
        ...getComparisonTrackedElements("basement"),
        ...getComparisonTrackedElements("office")
    ]));
}

function normalizeElementLabel(value) {
    return String(value || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function getTrackedElementAliases(roomKind) {
    const roomFamily = getEstimateRoomFamily(roomKind);

    if (roomFamily === "bathroom") {
        return {
            "Meuble lavabo": ["meuble lavabo", "vanite", "vanite lavabo", "meuble vanite"],
            Lavabo: ["lavabo", "vasque"],
            "Comptoir lavabo": ["comptoir lavabo", "comptoir", "dessus vanite", "plan lavabo"],
            Miroir: ["miroir", "mirror", "miroir led", "miroir del", "mirror halo", "backlit mirror"],
            Pharmacie: ["pharmacie", "armoire miroir", "medicine cabinet", "mirror cabinet", "colonne rangement", "linen tower", "side cabinet"],
            Douche: ["douche", "espace douche"],
            Bain: ["bain", "baignoire"],
            Toilettes: ["toilettes", "toilette", "wc"],
            Robinetterie: ["robinetterie", "robinets", "mitigeur"],
            "Éclairage": ["eclairage", "luminaires", "luminaire"],
            "Tuiles murales": ["tuiles murales", "ceramique murale", "revetement mural", "murs"],
            Plancher: ["plancher", "sol", "revetement de sol"]
        };
    }

    if (roomFamily === "laundry") {
        return {
            Armoires: ["armoires", "cabinets", "caissons"],
            Comptoirs: ["comptoirs", "comptoir", "plan de travail", "surface"],
            Dosseret: ["dosseret", "backsplash", "credence", "crédence", "tuile murale"],
            "Évier utilitaire": ["evier utilitaire", "évier utilitaire", "utility sink", "bac utilitaire", "cuve utilitaire"],
            Robinetterie: ["robinetterie", "robinet", "robinets", "mitigeur", "faucet", "tap"],
            Laveuse: ["laveuse", "machine a laver", "machine à laver", "washer"],
            "Sécheuse": ["secheuse", "sécheuse", "dryer"],
            Rangement: ["rangement", "storage", "shelving", "etagere", "étagère", "closet", "armoire"],
            "Éclairage": ["eclairage", "luminaires", "luminaire", "lighting"],
            Plancher: ["plancher", "sol", "floor", "revetement de sol", "revêtement de sol"]
        };
    }

    if (roomFamily === "basement") {
        return {
            Murs: ["murs", "mur", "walls", "wall", "drywall", "gypse"],
            Plafond: ["plafond", "ceiling"],
            Plancher: ["plancher", "sol", "floor", "revetement de sol", "revêtement de sol"],
            "Fenêtres": ["fenetres", "fenêtres", "windows", "window"],
            Portes: ["portes", "porte", "doors", "door"],
            Rangement: ["rangement", "storage", "closet", "placard", "etagere", "étagère"],
            "Éclairage": ["eclairage", "luminaires", "luminaire", "lighting"],
            Escalier: ["escalier", "stairs", "stair"]
        };
    }

    if (isDryRoomKind(roomKind)) {
        return {
            Murs: ["murs", "mur", "walls", "wall", "drywall", "gypse"],
            Plafond: ["plafond", "ceiling"],
            Plancher: ["plancher", "sol", "floor", "revetement de sol", "revêtement de sol"],
            "Fenêtres": ["fenetres", "fenêtres", "windows", "window"],
            Portes: ["portes", "porte", "doors", "door"],
            Rangement: ["rangement", "storage", "closet", "placard", "etagere", "étagère"],
            "Éclairage": ["eclairage", "luminaires", "luminaire", "lighting"]
        };
    }

    return {
        Armoires: ["armoires", "cabinets", "caissons"],
        Comptoirs: ["comptoirs", "comptoir", "plan de travail", "surface"],
        Dosseret: ["dosseret", "dosserets", "backsplash", "backsplashs", "credence", "credences", "metro", "metre", "tuile metro", "tuiles metro"],
        "Évier": ["evier", "eviers", "bac evier"],
        Robinetterie: ["robinetterie", "robinet", "robinets", "mitigeur", "col de cygne", "faucet", "tap"],
        "Cuisinière / Plaque": ["cuisiniere plaque", "cuisiniere", "plaque", "table cuisson", "appareil cuisson"],
        "Réfrigérateur": ["refrigerateur", "frigo"],
        "Poignées": ["poignees", "poignee", "quincaillerie"],
        "Éclairage": ["eclairage", "luminaires", "luminaire"],
        Plancher: ["plancher", "sol", "revetement de sol"]
    };
}

function getTrackedElementAliasesForElements(trackedElements = []) {
    const combinedAliases = {
        ...getTrackedElementAliases("bathroom"),
        ...getTrackedElementAliases("kitchen"),
        ...getTrackedElementAliases("laundry"),
        ...getTrackedElementAliases("basement"),
        ...getTrackedElementAliases("office")
    };

    return trackedElements.reduce((accumulator, elementName) => {
        accumulator[elementName] = combinedAliases[elementName] || [];
        return accumulator;
    }, {});
}

function normalizeDetectedRoomType(value) {
    const normalizedValue = normalizeComparisonDescription(value);

    if (!normalizedValue) {
        return "unknown";
    }

    if (normalizedValue.includes("sous sol") || normalizedValue.includes("sous-sol") || normalizedValue.includes("basement")) {
        return "basement";
    }

    if (normalizedValue.includes("buanderie") || normalizedValue.includes("laundry")) {
        return "laundry";
    }

    if (normalizedValue.includes("salle de bain") || normalizedValue.includes("bathroom") || normalizedValue === "sdb") {
        return "bathroom";
    }

    if (normalizedValue.includes("kitchenette") || normalizedValue.includes("cuisinette")) {
        return "kitchenette";
    }

    if (normalizedValue.includes("cuisine") || normalizedValue.includes("kitchen")) {
        return "kitchen";
    }

    if (normalizedValue.includes("chambre") || normalizedValue.includes("bedroom")) {
        return "bedroom";
    }

    if (normalizedValue.includes("salon") || normalizedValue.includes("living room") || normalizedValue.includes("family room")) {
        return "living-room";
    }

    if (normalizedValue.includes("salle a manger") || normalizedValue.includes("dining room")) {
        return "dining-room";
    }

    if (normalizedValue.includes("bureau") || normalizedValue.includes("office")) {
        return "office";
    }

    if (normalizedValue.includes("couloir") || normalizedValue.includes("hallway") || normalizedValue.includes("corridor")) {
        return "hallway";
    }

    if (normalizedValue.includes("entree") || normalizedValue.includes("entryway") || normalizedValue.includes("foyer")) {
        return "entryway";
    }

    if (normalizedValue.includes("autre") || normalizedValue.includes("other")) {
        return "other";
    }

    return "unknown";
}

function formatDetectedRoomType(roomType) {
    if (roomType === "basement") {
        return "sous-sol";
    }

    if (roomType === "laundry") {
        return "buanderie";
    }

    if (roomType === "bathroom") {
        return "salle de bain";
    }

    if (roomType === "kitchenette") {
        return "cuisinette";
    }

    if (roomType === "kitchen") {
        return "cuisine";
    }

    if (roomType === "bedroom") {
        return "chambre";
    }

    if (roomType === "living-room") {
        return "salon";
    }

    if (roomType === "dining-room") {
        return "salle a manger";
    }

    if (roomType === "office") {
        return "bureau";
    }

    if (roomType === "hallway") {
        return "couloir";
    }

    if (roomType === "entryway") {
        return "entree";
    }

    if (roomType === "other") {
        return "autre piece";
    }

    return "piece non determinee";
}

function extractDetectedRoomType(text) {
    const lines = String(text || "")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    const explicitTypeLine = lines.find((line) => /type de pi[eè]ce|type de piece|room type/i.test(line));

    if (explicitTypeLine) {
        const separatorIndex = explicitTypeLine.search(/[:\-]/);
        const explicitValue = separatorIndex >= 0
            ? explicitTypeLine.slice(separatorIndex + 1).trim()
            : explicitTypeLine;
        const normalizedExplicitValue = normalizeDetectedRoomType(explicitValue);

        if (normalizedExplicitValue !== "unknown") {
            return normalizedExplicitValue;
        }
    }

    const normalizedText = normalizeComparisonDescription(text);

    if (normalizedText.includes("sous sol") || normalizedText.includes("sous-sol") || normalizedText.includes("basement")) {
        return "basement";
    }

    if (normalizedText.includes("buanderie") || normalizedText.includes("laundry") || normalizedText.includes("laveuse") || normalizedText.includes("secheuse") || normalizedText.includes("sécheuse")) {
        return "laundry";
    }

    if (normalizedText.includes("douche") || normalizedText.includes("baignoire") || normalizedText.includes("vanite") || normalizedText.includes("lavabo") || normalizedText.includes("toilettes")) {
        return "bathroom";
    }

    if (normalizedText.includes("kitchenette") || normalizedText.includes("cuisinette")) {
        return "kitchenette";
    }

    if (normalizedText.includes("armoires") || normalizedText.includes("comptoir") || normalizedText.includes("evier") || normalizedText.includes("refrigerateur") || normalizedText.includes("cuisiniere")) {
        return "kitchen";
    }

    if (normalizedText.includes("chambre") || normalizedText.includes("bedroom")) {
        return "bedroom";
    }

    if (normalizedText.includes("salon") || normalizedText.includes("living room") || normalizedText.includes("family room")) {
        return "living-room";
    }

    if (normalizedText.includes("salle a manger") || normalizedText.includes("dining room")) {
        return "dining-room";
    }

    if (normalizedText.includes("bureau") || normalizedText.includes("office")) {
        return "office";
    }

    if (normalizedText.includes("couloir") || normalizedText.includes("hallway") || normalizedText.includes("corridor")) {
        return "hallway";
    }

    if (normalizedText.includes("entree") || normalizedText.includes("entryway") || normalizedText.includes("foyer")) {
        return "entryway";
    }

    return "unknown";
}

function inferFallbackComparisonRoomType({ analysisText = "", elementMap = {}, fallbackRoomKind = "kitchen" } = {}) {
    const normalizedFallbackRoomKind = normalizeEstimateRoomKind(fallbackRoomKind);
    const explicitRoomType = extractDetectedRoomType(analysisText);
    const normalizedText = normalizeComparisonDescription(analysisText);
    const basementProgramHint = /(basement|sous sol|sous-sol)/.test(normalizedText);
    const laundryProgramHint = /(laundry|buanderie|laveuse|secheuse|sécheuse|utility sink|evier utilitaire)/.test(normalizedText);
    const kitchenProgramHint = /(kitchenette|cuisinette|kitchen|cuisine|armoires|comptoir|evier|hotte|refrigerateur|cuisiniere)/.test(normalizedText);
    const kitchenetteProgramHint = /(kitchenette|cuisinette)/.test(normalizedText);
    const bathroomProgramHint = /(bathroom|salle de bain|douche|bain|toilette|lavabo|vanite)/.test(normalizedText);
    const dryRoomProgramHint = /(bedroom|chambre|living room|salon|family room|dining room|salle a manger|office|bureau|hallway|couloir|entryway|entree|foyer|mudroom)/.test(normalizedText);
    const basementElements = new Set(["Murs", "Plafond", "Plancher", "Fenêtres", "Portes", "Rangement", "Éclairage", "Escalier"]);
    const laundryElements = new Set(["Armoires", "Comptoirs", "Dosseret", "Évier utilitaire", "Robinetterie", "Laveuse", "Sécheuse", "Rangement", "Éclairage", "Plancher"]);
    const dryRoomElements = new Set(["Murs", "Plafond", "Plancher", "Fenêtres", "Portes", "Rangement", "Éclairage"]);
    const kitchenElements = new Set(["Armoires", "Comptoirs", "Dosseret", "Évier", "Robinetterie", "Hotte", "Cuisinière / Plaque", "Réfrigérateur", "Éclairage", "Plancher"]);
    const bathroomElements = new Set(["Meuble lavabo", "Lavabo", "Comptoir lavabo", "Miroir", "Pharmacie", "Douche", "Bain", "Toilettes", "Robinetterie", "Éclairage", "Plancher", "Tuiles murales"]);

    let basementVisibleCount = 0;
    let laundryVisibleCount = 0;
    let dryRoomVisibleCount = 0;
    let kitchenVisibleCount = 0;
    let bathroomVisibleCount = 0;

    Object.entries(elementMap || {}).forEach(([elementName, description]) => {
        if (isAbsentElementDescription(description)) {
            return;
        }

        if (basementElements.has(elementName)) {
            basementVisibleCount += 1;
        }

        if (laundryElements.has(elementName)) {
            laundryVisibleCount += 1;
        }

        if (dryRoomElements.has(elementName)) {
            dryRoomVisibleCount += 1;
        }

        if (kitchenElements.has(elementName)) {
            kitchenVisibleCount += 1;
        }

        if (bathroomElements.has(elementName)) {
            bathroomVisibleCount += 1;
        }
    });

    if (explicitRoomType === "laundry" || (laundryProgramHint && laundryVisibleCount >= 1)) {
        return "laundry";
    }

    if (explicitRoomType === "basement" || (basementProgramHint && basementVisibleCount >= 1)) {
        return "basement";
    }

    if (["bedroom", "living-room", "dining-room", "office", "hallway", "entryway"].includes(explicitRoomType)) {
        return explicitRoomType;
    }

    if ((explicitRoomType === "bathroom" && kitchenVisibleCount >= Math.max(2, bathroomVisibleCount + 1))
        || (kitchenProgramHint && !bathroomProgramHint && kitchenVisibleCount >= 1)) {
        return kitchenetteProgramHint ? "kitchenette" : "kitchen";
    }

    if ((explicitRoomType !== "bathroom" && bathroomVisibleCount >= Math.max(2, kitchenVisibleCount + 1))
        || (bathroomProgramHint && !kitchenProgramHint && bathroomVisibleCount >= 1)) {
        return "bathroom";
    }

    if (explicitRoomType !== "unknown") {
        return explicitRoomType;
    }

    if (isDryRoomKind(normalizedFallbackRoomKind) && (dryRoomProgramHint || dryRoomVisibleCount >= 2)) {
        return normalizedFallbackRoomKind;
    }

    if (kitchenProgramHint) {
        return kitchenetteProgramHint ? "kitchenette" : "kitchen";
    }

    if (laundryProgramHint) {
        return "laundry";
    }

    if (basementProgramHint) {
        return "basement";
    }

    return normalizedFallbackRoomKind;
}

function buildMaterialBoardImageInput(modelIdentifier, payload) {
    const normalizedRoomKind = normalizeEstimateRoomKind(payload.roomKind);
    const roomFamily = getEstimateRoomFamily(normalizedRoomKind);
    const roomLabel = formatEstimateRoomKind(normalizedRoomKind, "en");
    const trackedElements = getMaterialBoardTrackedElements(payload.roomKind).join(", ");
    const roomSpecificRules = roomFamily === "bathroom"
        ? [
            "Scope only the fixed renovation materials and fixtures that are truly visible.",
            "Ignore decor, textiles, accessories, movable furniture, and styling objects."
        ]
        : roomFamily === "kitchen"
            ? [
            "Scope only fixed renovation materials and fixtures relevant to the kitchen or kitchenette.",
            "Ignore all appliances, electronics, movable furniture, dining tables, chairs, decorations, accessories, dishes, and food.",
            "Use kitchen labels only: Armoires, Comptoirs, Dosseret, Évier, Robinetterie, Éclairage, Plancher.",
            "Never output bathroom labels such as meuble lavabo, lavabo, douche, bain, or toilettes for a kitchen image.",
            "Under Évier, describe the visible sink configuration and material, for example evier simple en inox.",
            "Under Robinetterie, describe the visible kitchen faucet finish and style, for example robinet en inox moderne.",
            "Under Dosseret, describe the visible backsplash or wall tile pattern and color, for example tuile murale hexagonale blanche.",
            "Under Plancher, include visible format and tone when readable, for example tuile 24x24 ton de gris.",
            "Under Éclairage, mention count and type when visible, for example 2 encastres au plafond.",
            "Under Comptoirs, mention the visible edge profile, slab cues, and whether the sink is sous plan when those cues are visible.",
            "Do not default a white smooth countertop to stratifie. Use quartz when slab cues such as subtle mineral veining, a straight or eased edge, a thicker profile, a waterfall return, or an undermount sink are visible.",
            "Use stratifie only when a postformed rounded edge, integrated backsplash, printed sheet pattern, laminate seam, or ABS edge is visible.",
            "Do not call a white laminate countertop bois massif unless clear wood grain and solid wood construction are visibly evident."
        ]
            : roomFamily === "laundry"
                ? [
                    "Scope only fixed renovation materials and fixtures relevant to a laundry or utility room.",
                    "Ignore movable baskets, detergent bottles, clothing, and loose accessories.",
                    "Use laundry labels only: Armoires, Comptoirs, Dosseret, Évier utilitaire, Robinetterie, Laveuse, Sécheuse, Rangement, Éclairage, Plancher."
                ]
                : roomFamily === "basement"
                    ? [
                        "Scope the visible lower-level shell and built-ins only.",
                        "Ignore movable furniture and decorations.",
                        "Use basement shell labels only: Murs, Plafond, Plancher, Fenêtres, Portes, Rangement, Éclairage, Escalier."
                    ]
                    : [
                        "Scope the visible dry-room shell and built-ins only.",
                        "Ignore movable furniture and decorations unless they are clearly built-in storage.",
                        "Use dry-room labels only: Murs, Plafond, Plancher, Fenêtres, Portes, Rangement, Éclairage."
                    ];
    const prompt = [
        `Analyze this generated or modified ${roomLabel} image for a material board.`,
        "Base the answer only on what is visible in this exact image.",
        "Do not infer hidden elements and do not reuse the renovation request as if it were already visible.",
        ...roomSpecificRules,
        `Return exactly one short French line for each of these elements in the format \"Element: description\" or \"Element: absent\": ${trackedElements}.`,
        "Each description must mention the visible dominant color, material, finish, and style when identifiable.",
        "For backsplash, wall tile, and floor tile, explicitly identify the tile color and pattern in French, for example metro noir, metro blanc, grand format gris, hexagone blanc. Do not confuse grout color with tile color.",
        "If a tile is black with white grout, say that the tile is black and the grout is white or pale.",
        payload.note ? `Contexte utilisateur prioritaire si compatible avec l'image visible: ${payload.note}.` : "",
        "Do not add any introduction or conclusion."
    ].filter(Boolean).join(" ");

    if (typeof modelIdentifier === "string" && modelIdentifier.includes("llama-3.2-11b-vision")) {
        return {
            image: payload.image.source,
            prompt,
            temperature: 0.1,
            max_tokens: 500
        };
    }

    return {
        image: payload.image.source,
        prompt,
        max_tokens: 500,
        temperature: 0.1
    };
}

function buildComparisonImageInput(modelIdentifier, payload) {
    const normalizedRoomKind = normalizeEstimateRoomKind(payload.roomKind);
    const roomFamily = getEstimateRoomFamily(normalizedRoomKind);
    const roomLabel = formatEstimateRoomKind(normalizedRoomKind, "en");
    const trackedElements = getAllComparisonTrackedElements().join(", ");
    const roomSpecificRules = roomFamily === "bathroom"
        ? [
            "Use bathroom vocabulary only when clearly visible.",
            "Do not infer hidden fixtures or decorative objects."
        ]
        : roomFamily === "kitchen"
            ? [
            "If the visible built program is a kitchenette or kitchen, classify it as cuisine or cuisinette even if the room may have been a former bathroom.",
            "Do not confuse kitchen cabinets with a bathroom vanity, and do not relabel a kitchen sink as lavabo.",
            "Ignore movable furniture and decorations; focus on built-in renovation elements."
        ]
            : roomFamily === "laundry"
                ? [
                    "If laundry equipment, utility sink, or service storage are clearly visible, classify the room as buanderie.",
                    "Do not relabel a utility sink as a bathroom vanity and do not invent kitchen cabinetry."
                ]
                : roomFamily === "basement"
                    ? [
                        "If the visible room is a lower-level shell or finish-out, classify it as sous-sol.",
                        "Focus on shell, openings, storage, stairs, and lighting before style commentary."
                    ]
                    : [
                        "If the visible room is a dry room such as a bedroom, office, hallway, or living space, classify it using the closest visible room type.",
                        "Do not relabel a dry room as kitchen or bathroom unless those built-in programs are clearly visible."
                    ];
    const prompt = [
        `Analyze this image for renovation comparison. The expected target context is ${roomLabel}, but the visible room may be different.`,
        "Describe only what is visible.",
        ...roomSpecificRules,
        'Start with exactly one French line in the format "Type de piece: salle de bain", "Type de piece: cuisine", "Type de piece: cuisinette", "Type de piece: sous-sol", "Type de piece: buanderie", "Type de piece: chambre", "Type de piece: bureau", "Type de piece: salon", "Type de piece: salle a manger", "Type de piece: couloir", "Type de piece: entree" or "Type de piece: autre".',
        `Return exactly one short French line for each of these elements in the format "Element: description" or "Element: absent": ${trackedElements}.`,
        "Focus on visible style, color, material, finish, and presence of each element.",
        "If the room changes category between before and after, state the visible category exactly and still fill every element line.",
        payload.requestText ? `Requested renovation context: ${payload.requestText}.` : ""
    ].filter(Boolean).join(" ");

    return {
        image: payload.image.source,
        prompt,
        max_tokens: 500,
        temperature: 0.1
    };
}

function parseElementChecklist(text, roomKind, trackedElements = null) {
    const effectiveTrackedElements = Array.isArray(trackedElements) && trackedElements.length > 0
        ? trackedElements
        : getComparisonTrackedElements(roomKind);
    const aliases = getTrackedElementAliasesForElements(effectiveTrackedElements);
    const lines = String(text || "")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    const elementMap = {};

    effectiveTrackedElements.forEach((elementName) => {
        const normalizedAliases = [elementName, ...(aliases[elementName] || [])]
            .map((alias) => normalizeElementLabel(alias));
        const matchingLine = lines.find((line) => {
            const cleanedLine = String(line || "")
                .replace(/^[-*•\s]+/, "")
                .replace(/^\*+/, "")
                .replace(/\*+$/, "")
                .trim();

            return normalizedAliases.some((alias) => {
                const matcher = new RegExp(`^${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s*[:\-]\s*|\\s+)`, "i");
                return matcher.test(normalizeElementLabel(cleanedLine));
            });
        });

        if (!matchingLine) {
            return;
        }

        const separatorIndex = matchingLine.search(/[:\-]/);
        const description = separatorIndex >= 0
            ? matchingLine.slice(separatorIndex + 1).trim()
            : matchingLine.trim();

        if (!description) {
            return;
        }

        elementMap[elementName] = description;
    });

    return elementMap;
}

function isAbsentElementDescription(value) {
    const normalizedValue = normalizeComparisonDescription(value);

    return !normalizedValue
        || normalizedValue === "absent"
        || normalizedValue === "non visible"
        || normalizedValue === "pas visible"
        || normalizedValue === "non discernable"
        || normalizedValue === "indiscernable";
}

function normalizeComparisonDescription(value) {
    return String(value || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9 ]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function compareElementMaps(beforeMap, afterMap, roomKind, trackedElements = null) {
    const effectiveTrackedElements = Array.isArray(trackedElements) && trackedElements.length > 0
        ? trackedElements
        : getComparisonTrackedElements(roomKind);
    const changedElements = [];
    const comparisons = [];

    effectiveTrackedElements.forEach((elementName) => {
        const beforeDescription = beforeMap[elementName] || "";
        const afterDescription = afterMap[elementName] || "";
        const normalizedBefore = normalizeComparisonDescription(beforeDescription);
        const normalizedAfter = normalizeComparisonDescription(afterDescription);

        if (!normalizedBefore && !normalizedAfter) {
            return;
        }

        const changed = normalizedBefore !== normalizedAfter;

        comparisons.push({
            element: elementName,
            before: beforeDescription || "absent",
            after: afterDescription || "absent",
            changed
        });

        if (changed) {
            changedElements.push(elementName);
        }
    });

    return {
        changedElements,
        comparisons
    };
}
function getRenovationTradeMap(roomKind) {
    if (roomKind === "bathroom") {
        return {
            "Meuble lavabo": ["Demolition et protection", "Menuiserie", "Installation vanite"],
            Lavabo: ["Plomberie", "Fourniture sanitaire"],
            "Comptoir lavabo": ["Comptoirs", "Installation comptoir"],
            Douche: ["Demolition et protection", "Plomberie", "Etancheite", "Pose ceramique", "Verre"],
            Bain: ["Demolition et protection", "Plomberie", "Installation bain"],
            Toilettes: ["Plomberie", "Fourniture sanitaire"],
            Robinetterie: ["Plomberie", "Finitions"],
            "Éclairage": ["Electricite", "Finitions"],
            "Tuiles murales": ["Preparation surfaces", "Etancheite", "Pose ceramique"],
            Plancher: ["Preparation surfaces", "Pose ceramique", "Finitions"]
        };
    }

    return {
        Armoires: ["Demolition et protection", "Ebenisterie", "Installation armoires"],
        Comptoirs: ["Comptoirs", "Installation comptoir", "Ajustements"],
        Dosseret: ["Preparation surfaces", "Pose dosseret", "Finitions"],
        "Évier": ["Plomberie", "Fourniture sanitaire"],
        "Cuisinière / Plaque": ["Electricite", "Installation appareil"],
        "Réfrigérateur": ["Installation appareil"],
        "Poignées": ["Quincaillerie", "Installation armoires"],
        "Éclairage": ["Electricite", "Finitions"],
        Plancher: ["Preparation surfaces", "Revetement de sol", "Finitions"]
    };
}

function buildRenovationWorkStatement(elementName, beforeDescription, afterDescription) {
    const beforeMissing = isAbsentElementDescription(beforeDescription);
    const afterMissing = isAbsentElementDescription(afterDescription);
    const beforeValue = String(beforeDescription || "").trim();
    const afterValue = String(afterDescription || "").trim();
    const normalizedElementName = String(elementName || "").toLowerCase();

    if (beforeMissing && afterMissing) {
        return "";
    }

    if (beforeMissing && !afterMissing) {
        return `Ajouter ${normalizedElementName} : ${afterValue}.`;
    }

    if (!beforeMissing && afterMissing) {
        return `Retirer ${normalizedElementName} existant (${beforeValue}) et reprendre les finis autour de la zone.`;
    }

    return `Remplacer ${normalizedElementName} visible (${beforeValue}) par ${afterValue}.`;
}

function resolveRenovationTargetRoomKind(roomKind, detectedAfterRoomType = "unknown") {
    if (detectedAfterRoomType === "bathroom") {
        return "bathroom";
    }

    if (detectedAfterRoomType === "kitchen" || detectedAfterRoomType === "kitchenette") {
        return "kitchen";
    }

    return roomKind === "bathroom" ? "bathroom" : "kitchen";
}

function getRenovationStructuralElements(roomKind) {
    if (roomKind === "bathroom") {
        return ["Meuble lavabo", "Lavabo", "Comptoir lavabo", "Douche", "Bain", "Toilettes", "Tuiles murales", "Plancher", "Robinetterie", "Éclairage"];
    }

    return ["Armoires", "Comptoirs", "Dosseret", "Plancher", "Évier", "Robinetterie", "Hotte", "Cuisinière / Plaque", "Réfrigérateur", "Éclairage"];
}

function getRenovationElementChangeType(entry = null) {
    const beforeMissing = isAbsentElementDescription(entry?.before);
    const afterMissing = isAbsentElementDescription(entry?.after);

    if (beforeMissing && !afterMissing) {
        return "added";
    }

    if (!beforeMissing && afterMissing) {
        return "removed";
    }

    if (!beforeMissing && !afterMissing) {
        return "replaced";
    }

    return "unknown";
}

const RENOVATION_FIXTURE_ELEMENTS = new Set([
    "Évier",
    "Robinetterie",
    "Hotte",
    "Cuisinière / Plaque",
    "Réfrigérateur",
    "Éclairage",
    "Poignées",
    "Lavabo",
    "Toilettes",
    "Bain"
]);

const RENOVATION_SURFACE_ELEMENTS = new Set([
    "Armoires",
    "Comptoirs",
    "Dosseret",
    "Plancher",
    "Meuble lavabo",
    "Comptoir lavabo",
    "Tuiles murales",
    "Douche",
    "Couleur générale"
]);

function getRenovationQuantitySignal(elementName, roomKind, transitionKind = "partial") {
    const scaleLabel = transitionKind === "conversion"
        ? "conversion-visible"
        : transitionKind === "complete"
            ? "room-wide"
            : "targeted";
    const confidence = transitionKind === "partial" ? "medium" : "low";

    if (elementName === "Armoires") {
        return {
            measureType: "linear-feet",
            unitLabel: "lf",
            low: transitionKind === "partial" ? 4 : 6,
            high: transitionKind === "partial" ? 10 : 18,
            source: "visual-plus-catalog",
            confidence,
            scaleLabel
        };
    }

    if (elementName === "Comptoirs") {
        return {
            measureType: "surface-sqft",
            unitLabel: "sqft",
            low: roomKind === "bathroom" ? 4 : 10,
            high: roomKind === "bathroom" ? 12 : (transitionKind === "partial" ? 24 : 45),
            source: "visual-plus-catalog",
            confidence,
            scaleLabel
        };
    }

    if (elementName === "Dosseret" || elementName === "Tuiles murales" || elementName === "Douche") {
        return {
            measureType: "surface-sqft",
            unitLabel: "sqft",
            low: elementName === "Douche" ? 30 : 12,
            high: elementName === "Douche" ? 90 : (roomKind === "bathroom" ? 55 : 40),
            source: "visual-plus-catalog",
            confidence: "low",
            scaleLabel
        };
    }

    if (elementName === "Plancher") {
        return {
            measureType: "surface-sqft",
            unitLabel: "sqft",
            low: roomKind === "bathroom" ? 25 : 35,
            high: roomKind === "bathroom" ? 80 : 120,
            source: "visual-plus-catalog",
            confidence: "low",
            scaleLabel
        };
    }

    if (elementName === "Poignées") {
        return {
            measureType: "hardware-count",
            unitLabel: "count",
            low: 6,
            high: 20,
            source: "visual-plus-catalog",
            confidence: "low",
            scaleLabel
        };
    }

    return {
        measureType: "unit-count",
        unitLabel: "count",
        low: 1,
        high: 1,
        source: "visual",
        confidence: "medium",
        scaleLabel
    };
}

function classifySubmissionKind({ transition = null, changeRecords = [] }) {
    if (!transition) {
        return "partial-renovation";
    }

    if (transition.kind === "conversion") {
        return "room-conversion";
    }

    if (transition.kind === "complete") {
        return "full-room-renovation";
    }

    const effectiveRecords = Array.isArray(changeRecords) ? changeRecords.filter(Boolean) : [];

    if (effectiveRecords.length === 0) {
        return "partial-renovation";
    }

    const onlyFixtures = effectiveRecords.every((record) => RENOVATION_FIXTURE_ELEMENTS.has(record.element));
    if (onlyFixtures) {
        return "fixture-replacement";
    }

    const onlySurfaceRefresh = effectiveRecords.every((record) => RENOVATION_SURFACE_ELEMENTS.has(record.element))
        && effectiveRecords.every((record) => record.changeType === "replaced");
    if (onlySurfaceRefresh) {
        return "surface-refresh";
    }

    return "partial-renovation";
}

const RENOVATION_PLUMBING_ELEMENTS = new Set([
    "Évier",
    "Robinetterie",
    "Lavabo",
    "Toilettes",
    "Douche",
    "Bain",
    "Meuble lavabo",
    "Comptoir lavabo"
]);

const RENOVATION_PLUMBING_GROUPS = {
    kitchen: [
        {
            id: "sink-line",
            label: "ligne d'evier",
            labelEn: "sink line",
            directLabels: ["Évier", "Robinetterie"],
            anchorLabels: ["Armoires", "Comptoirs"]
        }
    ],
    bathroom: [
        {
            id: "vanity-zone",
            label: "zone vanite",
            labelEn: "vanity zone",
            directLabels: ["Lavabo", "Robinetterie"],
            anchorLabels: ["Meuble lavabo", "Comptoir lavabo", "Miroir", "Pharmacie"]
        },
        {
            id: "toilet-zone",
            label: "toilette",
            labelEn: "toilet",
            directLabels: ["Toilettes"],
            anchorLabels: []
        },
        {
            id: "shower-zone",
            label: "douche",
            labelEn: "shower",
            directLabels: ["Douche"],
            anchorLabels: ["Tuiles murales"]
        },
        {
            id: "bath-zone",
            label: "bain",
            labelEn: "bath",
            directLabels: ["Bain"],
            anchorLabels: ["Tuiles murales"]
        }
    ]
};

const PLACEMENT_WALL_LABELS = {
    "facing-entry": { fr: "mur face a l'entree", en: "wall facing the entry" },
    "left-of-entry": { fr: "mur de gauche", en: "left wall" },
    "right-of-entry": { fr: "mur de droite", en: "right wall" },
    "entry-wall": { fr: "mur d'entree", en: "entry wall" },
    "back-wall": { fr: "mur du fond", en: "back wall" },
    center: { fr: "zone centrale", en: "central zone" },
    unknown: { fr: "position inconnue", en: "unknown position" }
};

const PLACEMENT_ALIGNMENT_LABELS = {
    left: { fr: "alignement gauche", en: "left alignment" },
    center: { fr: "alignement centre", en: "center alignment" },
    right: { fr: "alignement droit", en: "right alignment" },
    unknown: { fr: "alignement inconnu", en: "unknown alignment" }
};

function isPlumbingRelatedElement(elementName = "") {
    return RENOVATION_PLUMBING_ELEMENTS.has(String(elementName || "").trim());
}

function normalizePlacementCue(placement = null) {
    if (!placement || typeof placement !== "object" || Array.isArray(placement)) {
        return {
            wallRelation: "unknown",
            alignment: "unknown",
            zone: ""
        };
    }

    return {
        wallRelation: String(placement.wallRelation || "").trim() || "unknown",
        alignment: String(placement.alignment || "").trim() || "unknown",
        zone: String(placement.zone || "").trim()
    };
}

function hasComparablePlacementCue(placement = null) {
    const normalizedPlacement = normalizePlacementCue(placement);

    return normalizedPlacement.wallRelation !== "unknown"
        || normalizedPlacement.alignment !== "unknown"
        || Boolean(normalizedPlacement.zone);
}

function placementsClearlyDiffer(beforePlacement = null, afterPlacement = null) {
    if (!hasComparablePlacementCue(beforePlacement) || !hasComparablePlacementCue(afterPlacement)) {
        return false;
    }

    const normalizedBefore = normalizePlacementCue(beforePlacement);
    const normalizedAfter = normalizePlacementCue(afterPlacement);

    if (
        normalizedBefore.wallRelation !== "unknown"
        && normalizedAfter.wallRelation !== "unknown"
        && normalizedBefore.wallRelation !== normalizedAfter.wallRelation
    ) {
        return true;
    }

    if (
        normalizedBefore.alignment !== "unknown"
        && normalizedAfter.alignment !== "unknown"
        && normalizedBefore.alignment !== normalizedAfter.alignment
    ) {
        return true;
    }

    return Boolean(normalizedBefore.zone && normalizedAfter.zone && normalizedBefore.zone !== normalizedAfter.zone);
}

function placementsClearlyMatch(beforePlacement = null, afterPlacement = null) {
    if (!hasComparablePlacementCue(beforePlacement) || !hasComparablePlacementCue(afterPlacement)) {
        return false;
    }

    const normalizedBefore = normalizePlacementCue(beforePlacement);
    const normalizedAfter = normalizePlacementCue(afterPlacement);
    const hasComparableWall = normalizedBefore.wallRelation !== "unknown" && normalizedAfter.wallRelation !== "unknown";
    const hasComparableAlignment = normalizedBefore.alignment !== "unknown" && normalizedAfter.alignment !== "unknown";
    const hasComparableZone = Boolean(normalizedBefore.zone && normalizedAfter.zone);

    if (!hasComparableWall && !hasComparableAlignment && !hasComparableZone) {
        return false;
    }

    return (!hasComparableWall || normalizedBefore.wallRelation === normalizedAfter.wallRelation)
        && (!hasComparableAlignment || normalizedBefore.alignment === normalizedAfter.alignment)
        && (!hasComparableZone || normalizedBefore.zone === normalizedAfter.zone);
}

function isStructuredGroupVisible(result = null, group = null) {
    if (!result || !group) {
        return false;
    }

    const elements = result?.elements && typeof result.elements === "object" ? result.elements : {};

    return [...(group.directLabels || []), ...(group.anchorLabels || [])]
        .some((label) => Boolean(elements[label]?.present));
}

function pickStructuredGroupPlacement(result = null, group = null) {
    if (!result || !group) {
        return null;
    }

    const elements = result?.elements && typeof result.elements === "object" ? result.elements : {};
    const placements = result?.spatialLayout?.placements && typeof result.spatialLayout.placements === "object"
        ? result.spatialLayout.placements
        : {};

    const placementCandidates = [
        ...((group.directLabels || []).map((label) => ({ label, sourceKind: "direct" }))),
        ...((group.anchorLabels || []).map((label) => ({ label, sourceKind: "anchor" })))
    ];

    for (const candidate of placementCandidates) {
        if (!elements[candidate.label]?.present) {
            continue;
        }

        const placement = placements[candidate.label] || null;

        if (!hasComparablePlacementCue(placement)) {
            continue;
        }

        return {
            sourceLabel: candidate.label,
            sourceKind: candidate.sourceKind,
            ...normalizePlacementCue(placement)
        };
    }

    return null;
}

function formatPlacementCue(placement = null, language = "fr") {
    if (!hasComparablePlacementCue(placement)) {
        return "";
    }

    const normalizedPlacement = normalizePlacementCue(placement);
    const wallLabel = PLACEMENT_WALL_LABELS[normalizedPlacement.wallRelation]?.[language] || "";
    const alignmentLabel = PLACEMENT_ALIGNMENT_LABELS[normalizedPlacement.alignment]?.[language] || "";
    const zoneLabel = normalizedPlacement.zone || "";

    return [wallLabel, alignmentLabel, zoneLabel].filter(Boolean).join(", ");
}

function getPlanSegmentLengthFeet(segment, pixelsPerFoot = 10) {
    if (typeof segment?.lengthFeet === "number" && Number.isFinite(segment.lengthFeet)) {
        return segment.lengthFeet;
    }

    const distancePixels = Math.hypot((segment?.x2 || 0) - (segment?.x1 || 0), (segment?.y2 || 0) - (segment?.y1 || 0));
    return distancePixels / pixelsPerFoot;
}

function roundMeasurementGroundingFeet(value = 0) {
    return Math.round(value * 4) / 4;
}

function formatMeasurementGroundingFeet(value = 0) {
    const roundedValue = roundMeasurementGroundingFeet(value);

    if (!Number.isFinite(roundedValue) || roundedValue <= 0) {
        return "";
    }

    return roundedValue.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
}

function buildPlanWallLengthCandidates(plan = null) {
    const walls = Array.isArray(plan?.walls) ? plan.walls : [];
    const pixelsPerFoot = Number(plan?.scale?.pixelsPerFoot) || 10;
    const sortedLengths = walls
        .map((wall) => roundMeasurementGroundingFeet(getPlanSegmentLengthFeet(wall, pixelsPerFoot)))
        .filter((value) => Number.isFinite(value) && value >= 1)
        .sort((left, right) => right - left);
    const uniqueLengths = [];

    sortedLengths.forEach((value) => {
        if (!uniqueLengths.some((candidate) => Math.abs(candidate - value) < 0.35)) {
            uniqueLengths.push(value);
        }
    });

    return uniqueLengths.slice(0, 3);
}

function formatMeasurementGroundingWallList(wallRelations = [], language = "fr") {
    const labels = wallRelations
        .map((relation) => PLACEMENT_WALL_LABELS[relation]?.[language] || "")
        .filter(Boolean);

    if (labels.length === 0) {
        return "";
    }

    if (labels.length === 1) {
        return labels[0];
    }

    if (labels.length === 2) {
        return language === "en"
            ? `${labels[0]} and ${labels[1]}`
            : `${labels[0]} et ${labels[1]}`;
    }

    return language === "en"
        ? `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`
        : `${labels.slice(0, -1).join(", ")} et ${labels[labels.length - 1]}`;
}

function pickMeasurementGroundingPlacement(record = null) {
    if (hasComparablePlacementCue(record?.afterPlacement)) {
        return normalizePlacementCue(record.afterPlacement);
    }

    if (hasComparablePlacementCue(record?.beforePlacement)) {
        return normalizePlacementCue(record.beforePlacement);
    }

    return null;
}

function buildMeasurementGroundingHypotheses({ planningContext = null, changeRecords = [] } = {}) {
    const normalizedPlanningContext = planningContext && typeof planningContext === "object" ? planningContext : null;
    const plan = normalizedPlanningContext?.plan || null;
    const roomMetrics = normalizedPlanningContext?.roomMetrics || null;
    const measurements = normalizedPlanningContext?.measurements || null;
    const hasPlanGeometry = Boolean(normalizedPlanningContext?.hasPlanGeometry);
    const wallCount = Number(roomMetrics?.wallCount) || (Array.isArray(plan?.walls) ? plan.walls.length : 0);
    const plannerCompletenessScore = Number(roomMetrics?.plannerCompletenessScore) || 0;
    const hasClosedRoom = Boolean(roomMetrics?.closedRoom);
    const manualWidthFeet = Number(measurements?.roomDimensions?.widthFeet) || 0;
    const manualLengthFeet = Number(measurements?.roomDimensions?.lengthFeet) || 0;
    const hasManualRoomDimensions = Boolean(measurements?.roomDimensions?.useManual && manualWidthFeet > 0 && manualLengthFeet > 0);
    let plannerEnvelopeConfidence = 0;

    if (hasPlanGeometry) {
        plannerEnvelopeConfidence += 0.45;
        plannerEnvelopeConfidence += hasClosedRoom ? 0.25 : 0;
        plannerEnvelopeConfidence += wallCount >= 4 ? 0.15 : wallCount >= 3 ? 0.1 : 0;
        plannerEnvelopeConfidence += plannerCompletenessScore >= 65 ? 0.15 : plannerCompletenessScore >= 35 ? 0.08 : 0;
    }

    plannerEnvelopeConfidence = Math.max(0, Math.min(1, Math.round(plannerEnvelopeConfidence * 100) / 100));

    const normalizedChangeRecords = Array.isArray(changeRecords) ? changeRecords.filter(Boolean) : [];
    const prioritizedChangeRecords = normalizedChangeRecords.filter((record) => {
        const measureType = String(record?.quantitySignal?.measureType || "").trim().toLowerCase();
        return measureType === "linear-feet" || measureType === "sq-ft";
    });
    const buildPlacementRecords = (records = []) => records
        .map((record) => ({
            element: String(record?.element || "").trim(),
            placement: pickMeasurementGroundingPlacement(record)
        }))
        .filter((entry) => hasComparablePlacementCue(entry.placement));
    const prioritizedPlacementRecords = buildPlacementRecords(prioritizedChangeRecords);
    const fallbackPlacementRecords = buildPlacementRecords(normalizedChangeRecords);
    const prioritizedWallRelationCount = new Set(prioritizedPlacementRecords
        .map((entry) => String(entry?.placement?.wallRelation || "").trim())
        .filter((wallRelation) => wallRelation && wallRelation !== "unknown" && wallRelation !== "center")).size;
    const placementRecords = prioritizedPlacementRecords.length === 0
        ? fallbackPlacementRecords
        : (prioritizedWallRelationCount <= 1 && fallbackPlacementRecords.length > prioritizedPlacementRecords.length
            ? fallbackPlacementRecords
            : prioritizedPlacementRecords);
    const wallRelationCounts = new Map();
    let centeredFeatureCount = 0;

    placementRecords.forEach(({ placement }) => {
        const wallRelation = String(placement?.wallRelation || "").trim() || "unknown";

        if (wallRelation !== "unknown" && wallRelation !== "center") {
            wallRelationCounts.set(wallRelation, (wallRelationCounts.get(wallRelation) || 0) + 1);
        }

        if (wallRelation === "center" || /(?:ilot|îlot|island)/i.test(String(placement?.zone || ""))) {
            centeredFeatureCount += 1;
        }
    });

    const dominantWallRelations = [...wallRelationCounts.entries()]
        .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
        .map(([wallRelation]) => wallRelation)
        .slice(0, 2);
    const uniqueWallRelationCount = wallRelationCounts.size;
    const candidateWallLengthsFeet = buildPlanWallLengthCandidates(plan);

    if (!hasPlanGeometry && placementRecords.length === 0 && candidateWallLengthsFeet.length === 0) {
        return null;
    }

    let layoutPattern = "unknown";

    if (centeredFeatureCount > 0 && uniqueWallRelationCount === 0) {
        layoutPattern = "centered-feature";
    } else if (centeredFeatureCount > 0 && uniqueWallRelationCount > 0) {
        layoutPattern = "wall-plus-island";
    } else if (uniqueWallRelationCount === 1) {
        layoutPattern = "single-wall";
    } else if (uniqueWallRelationCount === 2) {
        layoutPattern = "two-wall";
    } else if (uniqueWallRelationCount > 2) {
        layoutPattern = "distributed";
    }

    const recommendedMeasurementSource = hasManualRoomDimensions
        ? "manual"
        : hasPlanGeometry && placementRecords.length > 0
            ? "hybrid"
            : hasPlanGeometry
                ? "plan"
                : "manual";
    const wallListFr = formatMeasurementGroundingWallList(dominantWallRelations, "fr");
    const wallListEn = formatMeasurementGroundingWallList(dominantWallRelations, "en");
    const candidateLengthLabelsFr = candidateWallLengthsFeet.slice(0, 2).map((value) => formatMeasurementGroundingFeet(value)).filter(Boolean);
    const candidateLengthLabelsEn = [...candidateLengthLabelsFr];
    const signalLines = [];
    const signalLinesEn = [];

    if (hasPlanGeometry) {
        signalLines.push(plannerEnvelopeConfidence >= 0.75
            ? "Le plan ferme deja une enveloppe exploitable pour cadrer la piece."
            : "Le plan fournit une enveloppe partielle qu'il faudra confirmer sur chantier.");
        signalLinesEn.push(plannerEnvelopeConfidence >= 0.75
            ? "The plan already closes a usable room envelope for pricing."
            : "The plan provides a partial room envelope that still needs chantier confirmation.");
    }

    if (wallListFr) {
        signalLines.push(layoutPattern === "wall-plus-island"
            ? `Le scope visible combine ${wallListFr} avec un element central.`
            : layoutPattern === "two-wall"
                ? `Le scope visible semble courir sur ${wallListFr}.`
                : `Le scope visible se concentre surtout sur ${wallListFr}.`);
        signalLinesEn.push(layoutPattern === "wall-plus-island"
            ? `Visible scope combines ${wallListEn} with a central feature.`
            : layoutPattern === "two-wall"
                ? `Visible scope appears to run across ${wallListEn}.`
                : `Visible scope mostly concentrates on ${wallListEn}.`);
    } else if (layoutPattern === "centered-feature") {
        signalLines.push("La photo montre surtout un element central a raccorder a l'enveloppe du plan.");
        signalLinesEn.push("The photo mostly shows a central feature that still needs to be tied back to the plan envelope.");
    }

    if (candidateLengthLabelsFr.length === 1) {
        signalLines.push(`Portee candidate du plan: ${candidateLengthLabelsFr[0]} pi.`);
        signalLinesEn.push(`Candidate plan run: ${candidateLengthLabelsEn[0]} ft.`);
    } else if (candidateLengthLabelsFr.length >= 2) {
        signalLines.push(`Portees candidates du plan: ${candidateLengthLabelsFr.join(" ou ")} pi.`);
        signalLinesEn.push(`Candidate plan runs: ${candidateLengthLabelsEn.join(" or ")} ft.`);
    }

    let nextCheck = "";
    let nextCheckEn = "";

    if (recommendedMeasurementSource === "hybrid") {
        nextCheck = candidateLengthLabelsFr.length >= 2
            ? `Valider quelle portee du plan correspond au mur visible avant d'ouvrir le montant (${candidateLengthLabelsFr.join(" ou ")} pi).`
            : `Valider quelle portion du mur visible porte vraiment les armoires ou comptoirs avant d'ouvrir le montant.`;
        nextCheckEn = candidateLengthLabelsEn.length >= 2
            ? `Confirm which plan run matches the visible wall before revealing the amount (${candidateLengthLabelsEn.join(" or ")} ft).`
            : "Confirm which share of the visible wall actually carries the cabinets or countertop before revealing the amount.";
    } else if (recommendedMeasurementSource === "plan") {
        nextCheck = "Confirmer sur chantier que l'enveloppe lue au plan correspond bien a la piece active avant de figer le montant.";
        nextCheckEn = "Confirm on site that the envelope read from the plan matches the active room before freezing the amount.";
    } else {
        nextCheck = "Ajouter ou confirmer les dimensions chantier avant d'ouvrir le montant.";
        nextCheckEn = "Add or confirm chantier dimensions before revealing the amount.";
    }

    const summary = [signalLines[0], signalLines[1]].filter(Boolean).join(" ") || signalLines[0] || nextCheck;
    const summaryEn = [signalLinesEn[0], signalLinesEn[1]].filter(Boolean).join(" ") || signalLinesEn[0] || nextCheckEn;

    return {
        plannerEnvelopeConfidence,
        recommendedMeasurementSource,
        layoutPattern,
        dominantWallRelations,
        candidateWallLengthsFeet,
        summary,
        summaryEn,
        nextCheck,
        nextCheckEn,
        signalLines: signalLines.slice(0, 3),
        signalLinesEn: signalLinesEn.slice(0, 3)
    };
}

function normalizePlacementElementLabel(value = "") {
    return normalizeWhitespace(value)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function pickStructuredElementPlacement(result = null, elementName = "") {
    const normalizedElementName = normalizePlacementElementLabel(elementName);

    if (!result || !normalizedElementName) {
        return null;
    }

    const elements = result?.elements && typeof result.elements === "object" ? result.elements : {};
    const placements = result?.spatialLayout?.placements && typeof result.spatialLayout.placements === "object"
        ? result.spatialLayout.placements
        : {};
    const match = Object.entries(placements).find(([label]) => normalizePlacementElementLabel(label) === normalizedElementName);

    if (!match) {
        return null;
    }

    const [sourceLabel, placement] = match;

    if (elements[sourceLabel] && elements[sourceLabel].present === false) {
        return null;
    }

    if (!hasComparablePlacementCue(placement)) {
        return null;
    }

    return {
        sourceLabel,
        sourceKind: normalizePlacementElementLabel(sourceLabel) === normalizedElementName ? "direct" : "alias",
        ...normalizePlacementCue(placement)
    };
}

function classifyElementPlacementStatus({ beforePlacement = null, afterPlacement = null, changeType = "" } = {}) {
    if (beforePlacement && afterPlacement) {
        if (placementsClearlyDiffer(beforePlacement, afterPlacement)) {
            return "moved";
        }

        if (placementsClearlyMatch(beforePlacement, afterPlacement)) {
            return "maintained";
        }

        return "visible-change";
    }

    if (afterPlacement) {
        return changeType === "added" ? "added" : "located-after";
    }

    if (beforePlacement) {
        return changeType === "removed" ? "removed" : "located-before";
    }

    return "unknown";
}

function buildElementPlacementSummary({ beforePlacement = null, afterPlacement = null, changeType = "", language = "fr", analysisMode = "before-after" } = {}) {
    const placementStatus = classifyElementPlacementStatus({ beforePlacement, afterPlacement, changeType });
    const beforeLabel = formatPlacementCue(beforePlacement, language);
    const afterLabel = formatPlacementCue(afterPlacement, language);
    const normalizedAnalysisMode = normalizeRenovationSubmissionAnalysisMode(analysisMode);
    const beforeImageLabel = language === "en" ? "image 1" : "image 1";
    const afterImageLabel = normalizedAnalysisMode === "inspiration-estimate"
        ? (language === "en" ? "reference image" : "image de reference")
        : (language === "en" ? "image 2" : "image 2");

    if (placementStatus === "maintained") {
        const placementLabel = afterLabel || beforeLabel;

        return placementLabel
            ? (language === "en"
                ? `Visible placement stays in place (${placementLabel}).`
                : `Implantation visible stable (${placementLabel}).`)
            : "";
    }

    if (beforeLabel && afterLabel) {
        return language === "en"
            ? `Visible placement: ${beforeImageLabel} ${beforeLabel} -> ${afterImageLabel} ${afterLabel}.`
            : `Implantation visible: ${beforeImageLabel} ${beforeLabel} -> ${afterImageLabel} ${afterLabel}.`;
    }

    if (afterLabel) {
        return language === "en"
            ? `New visible placement: ${afterImageLabel} ${afterLabel}.`
            : `Nouvelle implantation visible: ${afterImageLabel} ${afterLabel}.`;
    }

    if (beforeLabel) {
        return language === "en"
            ? `Original visible placement: ${beforeImageLabel} ${beforeLabel}.`
            : `Implantation d'origine visible: ${beforeImageLabel} ${beforeLabel}.`;
    }

    return "";
}

function buildPlumbingAssessmentGroupLine(groupAssessment, language = "fr") {
    if (!groupAssessment || typeof groupAssessment !== "object") {
        return "";
    }

    const groupLabel = language === "en"
        ? String(groupAssessment.labelEn || groupAssessment.label || "").trim()
        : String(groupAssessment.label || groupAssessment.labelEn || "").trim();

    if (!groupLabel) {
        return "";
    }

    if (groupAssessment.status === "moved") {
        const beforeLabel = formatPlacementCue(groupAssessment.beforePlacement, language);
        const afterLabel = formatPlacementCue(groupAssessment.afterPlacement, language);
        return language === "en"
            ? `${groupLabel}: ${beforeLabel || "visible before"} -> ${afterLabel || "visible after"}.`
            : `${groupLabel}: ${beforeLabel || "visible avant"} -> ${afterLabel || "visible apres"}.`;
    }

    if (groupAssessment.status === "maintained") {
        const placementLabel = formatPlacementCue(groupAssessment.afterPlacement || groupAssessment.beforePlacement, language);
        return language === "en"
            ? `${groupLabel}: same visible location${placementLabel ? ` (${placementLabel})` : ""}.`
            : `${groupLabel}: meme implantation visible${placementLabel ? ` (${placementLabel})` : ""}.`;
    }

    return language === "en"
        ? `${groupLabel}: visible work, but the rough-in position stays unclear from the images.`
        : `${groupLabel}: travaux visibles, mais la position du rough-in reste incertaine sur les images.`;
}

function buildPlumbingAssessmentCopy(status = "uncertain", roomKind = "kitchen") {
    if (status === "maintained") {
        return roomKind === "bathroom"
            ? {
                label: "Plomberie en place",
                labelEn: "Plumbing kept in place",
                summary: "Les appareils sanitaires visibles restent dans leur implantation generale; le like-for-like est plus probable qu'un deplacement de rough-in.",
                summaryEn: "Visible plumbing fixtures stay in their general layout; like-for-like work is more likely than rough-in relocation."
            }
            : {
                label: "Plomberie en place",
                labelEn: "Plumbing kept in place",
                summary: "Les points d'eau visibles restent dans la meme zone; un remplacement like-for-like est plus probable qu'un deplacement de rough-in.",
                summaryEn: "Visible water points stay in the same zone; like-for-like replacement is more likely than rough-in relocation."
            };
    }

    if (status === "moved") {
        return roomKind === "bathroom"
            ? {
                label: "Plomberie deplacee",
                labelEn: "Plumbing moved",
                summary: "La comparaison indique un deplacement visible d'au moins un appareil sanitaire; l'adaptation des rough-ins devient probable.",
                summaryEn: "The comparison indicates a visible move of at least one plumbing fixture; rough-in adaptation becomes likely."
            }
            : {
                label: "Plomberie deplacee",
                labelEn: "Plumbing moved",
                summary: "La ligne d'evier ou le point d'eau change de position visible; l'adaptation des rough-ins devient probable.",
                summaryEn: "The sink line or water point shifts to a new visible location; rough-in adaptation becomes likely."
            };
    }

    if (status === "not-applicable") {
        return {
            label: "Plomberie non concernee",
            labelEn: "Plumbing not in scope",
            summary: "La comparaison ne montre pas de portee plomberie exploitable pour juger un deplacement.",
            summaryEn: "The comparison does not show a usable plumbing scope to judge relocation."
        };
    }

    return {
        label: "Plomberie a confirmer",
        labelEn: "Plumbing to confirm",
        summary: "La comparaison montre des travaux plomberie, mais le deplacement des rough-ins n'est pas assez lisible pour etre confirme.",
        summaryEn: "The comparison shows plumbing work, but rough-in relocation is not clear enough to confirm."
    };
}

function buildPlumbingRelocationAssessment({
    roomKind,
    comparisons = [],
    beforeStructured = null,
    afterStructured = null,
    transition = null,
    analysisMode = "before-after",
    architectureDrift = null
}) {
    const normalizedAnalysisMode = normalizeRenovationSubmissionAnalysisMode(analysisMode);
    const effectiveRoomKind = roomKind === "bathroom" ? "bathroom" : "kitchen";
    const plumbingGroups = RENOVATION_PLUMBING_GROUPS[effectiveRoomKind] || [];
    const comparisonEntries = Array.isArray(comparisons) ? comparisons : [];
    const plumbingComparisons = comparisonEntries.filter((entry) => isPlumbingRelatedElement(entry?.element));
    const plumbingChangesDetected = plumbingComparisons.some((entry) => Boolean(entry?.changed));

    if (!plumbingChangesDetected && transition?.kind !== "conversion") {
        const copy = buildPlumbingAssessmentCopy("not-applicable", effectiveRoomKind);

        return {
            status: "not-applicable",
            confidence: "low",
            ...copy,
            highlightLine: copy.summary,
            highlightLineEn: copy.summaryEn,
            pendingLine: "",
            pendingLineEn: "",
            evidence: [],
            evidenceEn: [],
            stableGroups: [],
            movedGroups: [],
            unresolvedGroups: []
        };
    }

    const groupAssessments = plumbingGroups
        .map((group) => {
            const beforeVisible = isStructuredGroupVisible(beforeStructured, group);
            const afterVisible = isStructuredGroupVisible(afterStructured, group);

            if (!beforeVisible && !afterVisible) {
                return null;
            }

            const beforePlacement = pickStructuredGroupPlacement(beforeStructured, group);
            const afterPlacement = pickStructuredGroupPlacement(afterStructured, group);
            let status = "unresolved";

            if (beforeVisible && afterVisible && beforePlacement && afterPlacement) {
                if (placementsClearlyDiffer(beforePlacement, afterPlacement)) {
                    status = "moved";
                } else if (placementsClearlyMatch(beforePlacement, afterPlacement)) {
                    status = "maintained";
                }
            }

            return {
                id: group.id,
                label: group.label,
                labelEn: group.labelEn,
                status,
                beforeVisible,
                afterVisible,
                beforePlacement,
                afterPlacement
            };
        })
        .filter(Boolean);

    const stableGroups = groupAssessments.filter((entry) => entry.status === "maintained");
    const movedGroups = groupAssessments.filter((entry) => entry.status === "moved");
    const unresolvedGroups = groupAssessments.filter((entry) => entry.status === "unresolved");
    const severeArchitectureDrift = String(architectureDrift?.severity || "").trim().toLowerCase() === "high";
    let status = "uncertain";
    let confidence = "low";

    if (normalizedAnalysisMode === "inspiration-estimate") {
        status = movedGroups.length > 0 ? "moved" : "uncertain";
        confidence = movedGroups.length > 0 ? "medium" : "low";
    } else if (transition?.kind === "conversion") {
        status = "moved";
        confidence = "medium";
    } else if (movedGroups.length > 0) {
        status = "moved";
        confidence = movedGroups.some((entry) => entry.beforePlacement?.sourceKind === "direct" && entry.afterPlacement?.sourceKind === "direct")
            ? "high"
            : "medium";
    } else if (groupAssessments.length > 0 && stableGroups.length === groupAssessments.length && unresolvedGroups.length === 0) {
        status = "maintained";
        confidence = stableGroups.every((entry) => entry.beforePlacement?.sourceKind === "direct" && entry.afterPlacement?.sourceKind === "direct")
            ? "high"
            : "medium";
    } else if (stableGroups.length > 0 && unresolvedGroups.length === 0) {
        status = "maintained";
        confidence = "medium";
    }

    if (severeArchitectureDrift && status !== "moved") {
        if (status === "maintained" && confidence === "medium") {
            status = "uncertain";
        }

        confidence = confidence === "high" ? "medium" : "low";
    }

    const copy = buildPlumbingAssessmentCopy(status, effectiveRoomKind);
    const evidence = [];
    const evidenceEn = [];

    if (transition?.kind === "conversion") {
        evidence.push("La transformation change le programme visible de la piece; les points plomberie ne peuvent plus etre consideres comme conserves en place.");
        evidenceEn.push("The room program visibly changes, so plumbing points can no longer be treated as kept in place.");
    }

    movedGroups.forEach((entry) => {
        evidence.push(buildPlumbingAssessmentGroupLine(entry, "fr"));
        evidenceEn.push(buildPlumbingAssessmentGroupLine(entry, "en"));
    });
    stableGroups.forEach((entry) => {
        evidence.push(buildPlumbingAssessmentGroupLine(entry, "fr"));
        evidenceEn.push(buildPlumbingAssessmentGroupLine(entry, "en"));
    });
    unresolvedGroups.forEach((entry) => {
        evidence.push(buildPlumbingAssessmentGroupLine(entry, "fr"));
        evidenceEn.push(buildPlumbingAssessmentGroupLine(entry, "en"));
    });

    if (normalizedAnalysisMode === "inspiration-estimate") {
        evidence.push("Photo modele utilisee pour l'estimation: confirmer sur place avant de chiffrer un deplacement de rough-in.");
        evidenceEn.push("A model photo is used for this estimate: confirm on site before pricing rough-in relocation.");
    } else if (severeArchitectureDrift) {
        evidence.push("Le cadrage et les ouvertures derivent entre les vues; la lecture plomberie doit etre confirmee sur place.");
        evidenceEn.push("The framing and visible openings drift between views; plumbing layout still needs field confirmation.");
    }

    const primarySummary = status === "maintained"
        ? (evidence[0] || copy.summary)
        : status === "moved"
            ? (evidence[0] || copy.summary)
            : copy.summary;
    const primarySummaryEn = status === "maintained"
        ? (evidenceEn[0] || copy.summaryEn)
        : status === "moved"
            ? (evidenceEn[0] || copy.summaryEn)
            : copy.summaryEn;
    const pendingLine = status === "uncertain"
        ? "Confirmer sur place si les rough-ins plomberie restent en place avant de chiffrer un deplacement."
        : status === "moved"
            ? "Valider le nouveau trace plomberie, le drain, les vents et les reprises de plancher ou de mur avant engagement final."
            : "";
    const pendingLineEn = status === "uncertain"
        ? "Confirm on site whether the plumbing rough-ins stay in place before pricing a relocation."
        : status === "moved"
            ? "Validate the new plumbing path, drain, venting, and floor or wall openings before final commitment."
            : "";

    return {
        status,
        confidence,
        ...copy,
        summary: primarySummary,
        summaryEn: primarySummaryEn,
        highlightLine: `${copy.label}: ${primarySummary}`,
        highlightLineEn: `${copy.labelEn}: ${primarySummaryEn}`,
        pendingLine,
        pendingLineEn,
        evidence: Array.from(new Set(evidence.filter(Boolean))).slice(0, 4),
        evidenceEn: Array.from(new Set(evidenceEn.filter(Boolean))).slice(0, 4),
        stableGroups: stableGroups.map((entry) => entry.label),
        movedGroups: movedGroups.map((entry) => entry.label),
        unresolvedGroups: unresolvedGroups.map((entry) => entry.label)
    };
}

function buildRenovationSubmissionAnalysis({ roomKind, beforeRoomType = "unknown", afterRoomType = "unknown", changedElements = [], comparisons = [], transition = null, scopePlan = null, planningContext = null, plumbingRelocation = null, beforeStructured = null, afterStructured = null, analysisMode = "before-after" }) {
    const effectiveTransition = transition || classifyRenovationTransition({
        roomKind,
        beforeRoomType,
        afterRoomType,
        changedElements,
        comparisons
    });
    const normalizedAnalysisMode = normalizeRenovationSubmissionAnalysisMode(analysisMode);
    const effectiveRoomKind = effectiveTransition.roomKind;
    const comparisonEntries = Array.isArray(comparisons) ? comparisons : [];
    const changeRecords = comparisonEntries
        .filter((entry) => entry?.changed && entry?.element)
        .map((entry) => {
            const changeType = getRenovationElementChangeType(entry);
            const structural = getRenovationStructuralElements(effectiveRoomKind).includes(entry.element);
            const beforePlacement = pickStructuredElementPlacement(beforeStructured, entry.element);
            const afterPlacement = pickStructuredElementPlacement(afterStructured, entry.element);
            const placementStatus = classifyElementPlacementStatus({
                beforePlacement,
                afterPlacement,
                changeType
            });

            return {
                element: entry.element,
                changeType,
                structural,
                before: String(entry.before || "absent").trim(),
                after: String(entry.after || "absent").trim(),
                confidence: String(entry.confidence || "medium").trim() || "medium",
                quantitySignal: getRenovationQuantitySignal(entry.element, effectiveRoomKind, effectiveTransition.kind),
                beforePlacement,
                afterPlacement,
                placementStatus,
                placementSummary: buildElementPlacementSummary({
                    beforePlacement,
                    afterPlacement,
                    changeType,
                    language: "fr",
                    analysisMode: normalizedAnalysisMode
                }),
                placementSummaryEn: buildElementPlacementSummary({
                    beforePlacement,
                    afterPlacement,
                    changeType,
                    language: "en",
                    analysisMode: normalizedAnalysisMode
                })
            };
        });
    const targetElements = Array.from(new Set([
        ...changeRecords.map((record) => record.element),
        ...(Array.isArray(changedElements) ? changedElements.filter(Boolean) : [])
    ])).filter(Boolean);
    const requiresDemolition = effectiveTransition.kind !== "partial"
        || changeRecords.some((record) => record.changeType === "removed" || record.changeType === "replaced");
    const requiresAdaptation = effectiveTransition.kind !== "partial"
        || targetElements.some((elementName) => ["Évier", "Robinetterie", "Hotte", "Cuisinière / Plaque", "Réfrigérateur", "Lavabo", "Toilettes", "Douche", "Bain", "Éclairage"].includes(elementName));
    const requiresReconstruction = changeRecords.some((record) => record.changeType === "added" || record.changeType === "replaced");
    const requiresFinishWork = targetElements.some((elementName) => ["Armoires", "Comptoirs", "Dosseret", "Plancher", "Tuiles murales", "Douche", "Meuble lavabo", "Comptoir lavabo", "Couleur générale"].includes(elementName));
    const hiddenWorkSignals = Array.from(new Set(
        Array.isArray(scopePlan?.hiddenWorkItems) ? scopePlan.hiddenWorkItems.filter(Boolean) : []
    ));
    const submissionKind = classifySubmissionKind({
        transition: effectiveTransition,
        changeRecords
    });
    const planningSummaryLines = Array.isArray(planningContext?.summaryLines)
        ? planningContext.summaryLines.filter(Boolean)
        : [];
    const measurementGroundingHypotheses = buildMeasurementGroundingHypotheses({
        planningContext,
        changeRecords
    });

    return {
        schemaVersion: "submission-analysis-v1",
        analysisMode: normalizedAnalysisMode,
        submissionKind,
        roomKind: effectiveRoomKind,
        beforeRoomType,
        afterRoomType,
        changedElements: targetElements,
        targetElements,
        changeRecords,
        confidence: scopePlan?.confidence || {
            score: 0.6,
            label: "Confiance modérée",
            note: "Analyse structurée initiale avant calibration chantier."
        },
        plumbingRelocation: plumbingRelocation && typeof plumbingRelocation === "object"
            ? {
                status: String(plumbingRelocation.status || "").trim() || "uncertain",
                confidence: String(plumbingRelocation.confidence || "").trim() || "low",
                label: String(plumbingRelocation.label || "").trim(),
                labelEn: String(plumbingRelocation.labelEn || "").trim(),
                summary: String(plumbingRelocation.summary || "").trim(),
                summaryEn: String(plumbingRelocation.summaryEn || "").trim(),
                highlightLine: String(plumbingRelocation.highlightLine || "").trim(),
                highlightLineEn: String(plumbingRelocation.highlightLineEn || "").trim(),
                pendingLine: String(plumbingRelocation.pendingLine || "").trim(),
                pendingLineEn: String(plumbingRelocation.pendingLineEn || "").trim(),
                evidence: Array.isArray(plumbingRelocation.evidence) ? plumbingRelocation.evidence.filter(Boolean) : [],
                evidenceEn: Array.isArray(plumbingRelocation.evidenceEn) ? plumbingRelocation.evidenceEn.filter(Boolean) : [],
                stableGroups: Array.isArray(plumbingRelocation.stableGroups) ? plumbingRelocation.stableGroups.filter(Boolean) : [],
                movedGroups: Array.isArray(plumbingRelocation.movedGroups) ? plumbingRelocation.movedGroups.filter(Boolean) : [],
                unresolvedGroups: Array.isArray(plumbingRelocation.unresolvedGroups) ? plumbingRelocation.unresolvedGroups.filter(Boolean) : []
            }
            : null,
        plannerContext: planningContext
            ? {
                hasPlanGeometry: Boolean(planningContext.hasPlanGeometry),
                measurementsProvided: Boolean(planningContext.measurements),
                roomMetrics: planningContext.roomMetrics || null,
                summaryLines: planningSummaryLines
            }
            : null,
        measurementGroundingHypotheses,
        scopeSignals: {
            requiresDemolition,
            requiresAdaptation,
            requiresReconstruction,
            requiresFinishWork
        },
        hiddenWorkSignals,
        summaryLines: [
            `Analysis mode: ${normalizedAnalysisMode}`,
            `Submission kind: ${submissionKind}`,
            `Target room: ${effectiveRoomKind}`,
            targetElements.length > 0 ? `Scoped elements: ${targetElements.join(", ")}` : "No scoped elements detected",
            effectiveTransition?.summaryLine || "",
            plumbingRelocation?.highlightLine || "",
            ...planningSummaryLines
        ].filter(Boolean)
    };
}

function buildSubmissionPlanningContext(payload = {}) {
    const plan = payload?.plan && typeof payload.plan === "object" ? payload.plan : null;
    const roomMetrics = payload?.roomMetrics && typeof payload.roomMetrics === "object" ? payload.roomMetrics : null;
    const measurements = payload?.measurements && typeof payload.measurements === "object" ? payload.measurements : null;
    const wallCount = Array.isArray(plan?.walls) ? plan.walls.length : 0;
    const doorCount = Array.isArray(plan?.doors) ? plan.doors.length : 0;
    const windowCount = Array.isArray(plan?.windows) ? plan.windows.length : 0;
    const hasPlanGeometry = wallCount > 0 || doorCount > 0 || windowCount > 0;
    const areaSqFt = Number(roomMetrics?.areaSqFt) || 0;
    const wallLinearFeet = Number(roomMetrics?.wallLinearFeet) || 0;

    return {
        plan,
        roomMetrics,
        measurements,
        hasPlanGeometry,
        summaryLines: [
            hasPlanGeometry ? `Plan recu: ${wallCount} mur(s), ${doorCount} porte(s), ${windowCount} fenetre(s).` : "",
            String(roomMetrics?.metricSourceSummary || "").trim(),
            areaSqFt > 0 ? `Surface estimee: ${Math.round(areaSqFt)} pi².` : "",
            wallLinearFeet > 0 ? `Perimetre exploitable: ${Math.round(wallLinearFeet * 10) / 10} pi lin.` : "",
            measurements ? "Mesures manuelles jointes a la soumission." : ""
        ].filter(Boolean)
    };
}

function classifyRenovationTransition({ roomKind, beforeRoomType = "unknown", afterRoomType = "unknown", changedElements = [], comparisons = [] }) {
    const effectiveRoomKind = resolveRenovationTargetRoomKind(roomKind, afterRoomType);
    const comparisonEntries = Array.isArray(comparisons) ? comparisons : [];
    const uniqueChangedElements = Array.from(new Set((Array.isArray(changedElements) ? changedElements : []).filter(Boolean)));
    const activeBeforeElements = comparisonEntries.filter((entry) => !isAbsentElementDescription(entry?.before)).map((entry) => entry.element).filter(Boolean);
    const activeAfterElements = comparisonEntries.filter((entry) => !isAbsentElementDescription(entry?.after)).map((entry) => entry.element).filter(Boolean);
    const uniqueVisibleElements = Array.from(new Set([...activeBeforeElements, ...activeAfterElements]));
    const structuralElements = new Set(getRenovationStructuralElements(effectiveRoomKind));
    const addedElements = [];
    const removedElements = [];
    const replacedElements = [];

    comparisonEntries.forEach((entry) => {
        if (!entry?.changed) {
            return;
        }

        const changeType = getRenovationElementChangeType(entry);

        if (changeType === "added") {
            addedElements.push(entry.element);
        } else if (changeType === "removed") {
            removedElements.push(entry.element);
        } else if (changeType === "replaced") {
            replacedElements.push(entry.element);
        }
    });

    const changedStructuralCount = uniqueChangedElements.filter((elementName) => structuralElements.has(elementName)).length;
    const totalVisibleElementCount = Math.max(uniqueVisibleElements.length, uniqueChangedElements.length, 1);
    const changeRatio = uniqueChangedElements.length / totalVisibleElementCount;
    const conversionDetected = beforeRoomType !== "unknown"
        && afterRoomType !== "unknown"
        && beforeRoomType !== afterRoomType;
    const addedOrRemovedCount = removedElements.length + addedElements.length;
    const broadStructuralReset = changedStructuralCount >= 6;
    const structuralRebuildDetected = changedStructuralCount >= 4 && addedOrRemovedCount >= 3;
    const dominantRoomCoverage = changeRatio >= 0.72 && changedStructuralCount >= 4;
    const widespreadProgramReset = addedOrRemovedCount >= 5;
    const completeRenovationDetected = !conversionDetected && (
        broadStructuralReset
        || structuralRebuildDetected
        || dominantRoomCoverage
        || widespreadProgramReset
    );
    const kind = conversionDetected
        ? "conversion"
        : completeRenovationDetected
            ? "complete"
            : "partial";
    const label = kind === "conversion"
        ? "Transformation de piece"
        : kind === "complete"
            ? "Renovation complete"
            : "Modification partielle";
    const summaryLine = kind === "conversion"
        ? `La logique chantier doit traiter une conversion visible de ${formatDetectedRoomType(beforeRoomType)} vers ${formatDetectedRoomType(afterRoomType)}.`
        : kind === "complete"
            ? "La logique chantier doit traiter une renovation complete de la piece existante avant reconstruction visible."
            : "La logique chantier peut rester ciblee sur les elements modifies visibles entre l'etat avant et l'etat apres.";

    return {
        roomKind: effectiveRoomKind,
        kind,
        label,
        beforeRoomType,
        afterRoomType,
        changedElements: uniqueChangedElements,
        addedElements,
        removedElements,
        replacedElements,
        activeBeforeElements: Array.from(new Set(activeBeforeElements)),
        activeAfterElements: Array.from(new Set(activeAfterElements)),
        changeRatio: Number(changeRatio.toFixed(2)),
        structuralChangeCount: changedStructuralCount,
        addedOrRemovedCount,
        summaryLine
    };
}

function normalizeRenovationSubmissionAnalysisMode(value = "") {
    return String(value || "").trim().toLowerCase() === "inspiration-estimate"
        ? "inspiration-estimate"
        : "before-after";
}

function buildRenovationSubmissionNarrativeContext(analysisMode = "before-after") {
    const normalizedAnalysisMode = normalizeRenovationSubmissionAnalysisMode(analysisMode);

    if (normalizedAnalysisMode === "inspiration-estimate") {
        return {
            analysisLead: "Analyse source + modele",
            targetLabel: "photo modele",
            objectiveSentence: "La renovation doit etre estimee a partir de la photo source pour se rapprocher du style, des finis et des postes visibles sur la photo modele.",
            comparisonSentence: "Le prompt de travaux a ete genere a partir des ecarts visibles entre la photo source et la photo modele.",
            fallbackComparisonSentence: "Le prompt de travaux reste prudent et demande une validation sur place avant de traduire l'inspiration en portee chantier engageable."
        };
    }

    return {
        analysisLead: "Analyse avant/apres",
        targetLabel: "photo apres",
        objectiveSentence: "La renovation doit etre executee a partir de la photo avant pour atteindre la photo apres.",
        comparisonSentence: "Le prompt de travaux a ete genere a partir des differences visibles entre les deux images.",
        fallbackComparisonSentence: "Le prompt de travaux est volontairement prudent et demande une validation sur place."
    };
}

function buildRenovationPromptFromComparison({ roomKind, comparisons, changedElements, transition = null, analysisMode = "before-after" }) {
    const roomLabel = roomKind === "bathroom" ? "salle de bain" : "cuisine";
    const narrativeContext = buildRenovationSubmissionNarrativeContext(analysisMode);
    const workStatements = (Array.isArray(comparisons) ? comparisons : [])
        .filter((entry) => entry?.changed)
        .map((entry) => buildRenovationWorkStatement(entry.element, entry.before, entry.after))
        .filter(Boolean);
    const changedElementList = Array.isArray(changedElements) ? changedElements.filter(Boolean) : [];

    if (workStatements.length === 0) {
        return `Aucun changement visible majeur detecte entre les images de ${roomLabel}. Validation sur place requise avant de preparer la soumission.`;
    }

    return [
        `Renovation de ${roomLabel} a cadrer depuis la photo source.`,
        narrativeContext.objectiveSentence,
        transition?.kind === "complete" ? "La transformation visible doit etre traitee comme une renovation complete avec demolition, adaptations techniques, reconstruction et finitions." : "",
        transition?.kind === "partial" ? "La transformation visible doit etre traitee comme une modification partielle ciblee sur les zones reellement modifiees." : "",
        `Travaux visibles a prevoir: ${workStatements.join(" ")}`,
        changedElementList.length > 0 ? `Elements touches: ${changedElementList.join(", ")}.` : "",
        "Conserver la disposition generale de la piece, les ouvertures et les elements non modifies.",
        "Prevoir demolition et protection, fourniture des materiaux, installation, ajustements, coordination de chantier et finitions selon les elements touches."
    ].filter(Boolean).join(" ");
}

function buildRenovationPromptFromDetectedRoomTransition({ beforeRoomType, afterRoomType, roomKind, comparisons = [], changedElements = [], transition = null, analysisMode = "before-after" }) {
    const requestedRoomLabel = roomKind === "bathroom" ? "salle de bain" : "cuisine";
    const beforeRoomLabel = formatDetectedRoomType(beforeRoomType);
    const afterRoomLabel = formatDetectedRoomType(afterRoomType);
    const narrativeContext = buildRenovationSubmissionNarrativeContext(analysisMode);
    const workStatements = (Array.isArray(comparisons) ? comparisons : [])
        .filter((entry) => entry?.changed)
        .map((entry) => buildRenovationWorkStatement(entry.element, entry.before, entry.after))
        .filter(Boolean);

    return [
        `Transformation majeure visible: la piece passe de ${beforeRoomLabel} a ${afterRoomLabel}.`,
        `Preparer une base de soumission orientee ${requestedRoomLabel} a partir de cette conversion visible.`,
        narrativeContext.objectiveSentence,
        transition?.summaryLine || "",
        workStatements.length > 0
            ? `Travaux visibles a prevoir: ${workStatements.join(" ")}`
            : `Prevoir demolition, retrait des anciens equipements, adaptation plomberie et electricite, nouveaux meubles, comptoirs, appareils, revetements et finitions selon la ${narrativeContext.targetLabel}.`,
        changedElements.length > 0 ? `Elements touches: ${changedElements.join(", ")}.` : "",
        "Validation sur place requise pour confirmer la portee cachee, les raccordements et la conformite du changement d'usage."
    ].filter(Boolean).join(" ");
}

const RENOVATION_SCOPE_TASK_MAP = {
    kitchen: {
        Armoires: {
            assumptions: [
                "Ajustements structuraux majeurs des caissons et redressement complet des murs exclus jusqu'au releve chantier.",
                "Les raccordements principaux demeurent dans leur zone actuelle."
            ],
            tasks: [
                { taskLabel: "Protection locale et dépose contrôlée des armoires visées", tradeName: "Preparation", hiddenWork: false },
                { taskLabel: "Pose, niveau et ajustements de l'ébénisterie", tradeName: "Ébénisterie", hiddenWork: false },
                { taskLabel: "Retouches de gypse, fillers et finitions autour des modules", tradeName: "Finition", hiddenWork: true }
            ]
        },
        Comptoirs: {
            assumptions: [
                "Le gabarit est standard sans angle complexe ni reprise lourde de support.",
                "Les percements spéciaux seront confirmés sur place."
            ],
            tasks: [
                { taskLabel: "Dépose locale et préparation du support de comptoir", tradeName: "Preparation", hiddenWork: false },
                { taskLabel: "Gabarit, coupes, pose et scellement du comptoir", tradeName: "Surfaces", hiddenWork: false },
                { taskLabel: "Fermeture des joints et finitions périphériques", tradeName: "Finition", hiddenWork: true }
            ]
        },
        Dosseret: {
            assumptions: [
                "Le support mural est sain hors petites reprises locales."
            ],
            tasks: [
                { taskLabel: "Préparation locale des murs derrière le dosseret", tradeName: "Preparation", hiddenWork: false },
                { taskLabel: "Pose, coupes et joints du dosseret", tradeName: "Carrelage", hiddenWork: false }
            ]
        },
        Plancher: {
            assumptions: [
                "Le sous-plancher est réutilisable hors reprises ponctuelles."
            ],
            tasks: [
                { taskLabel: "Protection et préparation locale du plancher", tradeName: "Preparation", hiddenWork: false },
                { taskLabel: "Pose, transitions et finitions de plancher", tradeName: "Plancher", hiddenWork: false },
                { taskLabel: "Retouches en rive, seuils et ajustements périphériques", tradeName: "Finition", hiddenWork: true }
            ]
        },
        Évier: {
            assumptions: [
                "Le meuble sous évier et les alimentations existantes sont réutilisables."
            ],
            tasks: [
                { taskLabel: "Protection locale et dépose du poste d'évier", tradeName: "Preparation", hiddenWork: false },
                { taskLabel: "Ajustement de découpe et scellement au comptoir", tradeName: "Surfaces", hiddenWork: true },
                { taskLabel: "Raccordement et essai du poste d'évier", tradeName: "Plomberie", hiddenWork: false }
            ]
        },
        Robinetterie: {
            assumptions: [
                "Les valves d'arrêt et les raccords existants sont en bon état."
            ],
            tasks: [
                { taskLabel: "Dépose, raccordement et mise en service de la robinetterie", tradeName: "Plomberie", hiddenWork: false },
                { taskLabel: "Scellement et retouches au point d'ancrage", tradeName: "Finition", hiddenWork: true }
            ]
        },
        Hotte: {
            assumptions: [
                "Le conduit et la sortie existante sont conservés ou compatibles."
            ],
            tasks: [
                { taskLabel: "Raccordement électrique et fixation de la hotte", tradeName: "Électricité", hiddenWork: false }
            ]
        },
        "Cuisinière / Plaque": {
            assumptions: [
                "Le circuit dédié demeure compatible avec l'appareil choisi."
            ],
            tasks: [
                { taskLabel: "Validation du circuit et ajustement du raccordement cuisson", tradeName: "Électricité", hiddenWork: false }
            ]
        },
        Réfrigérateur: {
            assumptions: [
                "Le raccord d'eau du réfrigérateur reste accessible."
            ],
            tasks: [
                { taskLabel: "Adaptation du raccord d'eau du réfrigérateur", tradeName: "Plomberie", hiddenWork: false }
            ]
        },
        Éclairage: {
            assumptions: [
                "Les circuits existants sont réutilisables sans ajout de panneau."
            ],
            tasks: [
                { taskLabel: "Dépose, raccordement et mise en service des luminaires visés", tradeName: "Électricité", hiddenWork: false }
            ]
        },
        Poignées: {
            assumptions: [
                "Les percements existants restent compatibles avec la nouvelle quincaillerie."
            ],
            tasks: [
                { taskLabel: "Pose et alignement de la quincaillerie décorative", tradeName: "Ébénisterie", hiddenWork: false }
            ]
        },
        "Couleur générale": {
            assumptions: [
                "La portée vise des retouches ciblées, pas une reconstruction complète de l'enveloppe."
            ],
            tasks: [
                { taskLabel: "Préparation locale et reprises de finition", tradeName: "Finition", hiddenWork: false }
            ]
        }
    },
    bathroom: {
        "Meuble lavabo": {
            assumptions: [
                "Le mur porteur et les fixations de la vanité sont adéquats sans renfort majeur."
            ],
            tasks: [
                { taskLabel: "Dépose locale et préparation de la zone vanité", tradeName: "Preparation", hiddenWork: false },
                { taskLabel: "Pose, aplomb et ajustements de la vanité", tradeName: "Installation", hiddenWork: false },
                { taskLabel: "Scellement et retouches visibles autour de la vanité", tradeName: "Finition", hiddenWork: true }
            ]
        },
        Lavabo: {
            assumptions: [
                "Le lavabo retenu est compatible avec le meuble ou le comptoir visé."
            ],
            tasks: [
                { taskLabel: "Pose, centrage et scellement du lavabo", tradeName: "Installation", hiddenWork: false },
                { taskLabel: "Raccordement et essai du lavabo", tradeName: "Plomberie", hiddenWork: false }
            ]
        },
        "Comptoir lavabo": {
            assumptions: [
                "Le support du comptoir est adéquat sans renfort majeur."
            ],
            tasks: [
                { taskLabel: "Pose, ajustement et scellement du comptoir lavabo", tradeName: "Installation", hiddenWork: false },
                { taskLabel: "Finitions périphériques du comptoir lavabo", tradeName: "Finition", hiddenWork: true }
            ]
        },
        Plancher: {
            assumptions: [
                "Le sous-plancher reste fonctionnel hors nivellement ponctuel."
            ],
            tasks: [
                { taskLabel: "Préparation locale et reprise du support de sol", tradeName: "Preparation", hiddenWork: false },
                { taskLabel: "Pose ciblée de la céramique de sol", tradeName: "Carrelage", hiddenWork: false },
                { taskLabel: "Seuils, coupes et raccords périphériques", tradeName: "Carrelage", hiddenWork: true }
            ]
        },
        "Tuiles murales": {
            assumptions: [
                "Les supports muraux sont sains hors petites corrections locales."
            ],
            tasks: [
                { taskLabel: "Préparation et reprise d'étanchéité locale des murs", tradeName: "Étanchéité", hiddenWork: false },
                { taskLabel: "Pose, coupes et joints de la céramique murale", tradeName: "Carrelage", hiddenWork: false },
                { taskLabel: "Traitement des détails de niche et raccords muraux", tradeName: "Carrelage", hiddenWork: true }
            ]
        },
        Douche: {
            assumptions: [
                "Aucune moisissure, pourriture ni reprise majeure de structure n'est incluse avant ouverture."
            ],
            tasks: [
                { taskLabel: "Protection locale et préparation de la zone douche", tradeName: "Preparation", hiddenWork: false },
                { taskLabel: "Réfection ciblée de l'étanchéité de douche", tradeName: "Étanchéité", hiddenWork: false },
                { taskLabel: "Pose des surfaces carrelées de douche", tradeName: "Carrelage", hiddenWork: false },
                { taskLabel: "Ajustement des raccordements de douche", tradeName: "Plomberie", hiddenWork: false },
                { taskLabel: "Verre, scellement et finitions de douche", tradeName: "Finition", hiddenWork: true }
            ]
        },
        Bain: {
            assumptions: [
                "Le tablier et les raccords principaux du bain sont accessibles."
            ],
            tasks: [
                { taskLabel: "Protection locale autour du bain", tradeName: "Preparation", hiddenWork: false },
                { taskLabel: "Ajustement des raccordements de bain", tradeName: "Plomberie", hiddenWork: false },
                { taskLabel: "Finitions périphériques du bain", tradeName: "Finition", hiddenWork: true }
            ]
        },
        Robinetterie: {
            assumptions: [
                "Les valves et raccords existants demeurent compatibles avec la nouvelle robinetterie."
            ],
            tasks: [
                { taskLabel: "Dépose, raccordement et mise en service de la robinetterie", tradeName: "Plomberie", hiddenWork: false },
                { taskLabel: "Scellement et ajustements visibles", tradeName: "Finition", hiddenWork: true }
            ]
        },
        Éclairage: {
            assumptions: [
                "Les circuits existants restent compatibles avec la modification visée."
            ],
            tasks: [
                { taskLabel: "Raccordement et validation des luminaires visés", tradeName: "Électricité", hiddenWork: false }
            ]
        },
        Toilettes: {
            assumptions: [
                "La bride et l'évacuation existantes sont réutilisables sans reprise lourde."
            ],
            tasks: [
                { taskLabel: "Dépose locale et préparation du point toilette", tradeName: "Preparation", hiddenWork: false },
                { taskLabel: "Pose, scellement et mise en service de la toilette", tradeName: "Plomberie", hiddenWork: false }
            ]
        },
        "Couleur générale": {
            assumptions: [
                "Les retouches visent l'enveloppe visible uniquement."
            ],
            tasks: [
                { taskLabel: "Préparation locale et retouches de finition", tradeName: "Finition", hiddenWork: false }
            ]
        }
    }
};

const RENOVATION_SCOPE_COMBINATION_RULES = {
    kitchen: [
        {
            requiredElements: ["Comptoirs", "Évier"],
            taskLabel: "Coordination gabarit, percements et scellement entre comptoir et évier",
            tradeName: "Surfaces",
            hiddenWork: true
        },
        {
            requiredElements: ["Comptoirs", "Robinetterie"],
            taskLabel: "Coordination des percements et scellement au droit de la robinetterie",
            tradeName: "Surfaces",
            hiddenWork: true
        },
        {
            requiredElements: ["Armoires", "Comptoirs"],
            taskLabel: "Mise à niveau des appuis avant gabarit du nouveau comptoir",
            tradeName: "Ébénisterie",
            hiddenWork: true
        },
        {
            requiredElements: ["Plancher", "Armoires"],
            taskLabel: "Transitions visibles au pourtour des armoires et coups de pied",
            tradeName: "Finition",
            hiddenWork: true
        }
    ],
    bathroom: [
        {
            requiredElements: ["Douche", "Tuiles murales"],
            taskLabel: "Chevauchement membrane et temps de séchage en zone humide",
            tradeName: "Étanchéité",
            hiddenWork: true
        },
        {
            requiredElements: ["Meuble lavabo", "Lavabo"],
            taskLabel: "Découpe, centrage et scellement entre vanité et lavabo",
            tradeName: "Installation",
            hiddenWork: true
        },
        {
            requiredElements: ["Meuble lavabo", "Comptoir lavabo"],
            taskLabel: "Alignement et scellement entre vanité et comptoir",
            tradeName: "Installation",
            hiddenWork: true
        },
        {
            requiredElements: ["Plancher", "Tuiles murales"],
            taskLabel: "Seuils, coupes et raccords sol/mur",
            tradeName: "Carrelage",
            hiddenWork: true
        },
        {
            requiredElements: ["Douche", "Robinetterie"],
            taskLabel: "Ajustement valves, garnitures et profondeur de pose en douche",
            tradeName: "Plomberie",
            hiddenWork: true
        }
    ]
};

const RENOVATION_PHASE_LABELS = {
    demolition: "Demolition et preparation",
    adaptation: "Adaptation technique",
    reconstruction: "Reconstruction",
    finishes: "Finitions et mise en service"
};

function inferRenovationTaskPhase(taskLabel = "", tradeName = "", changeType = "replaced") {
    const normalizedTaskLabel = normalizeComparisonDescription(taskLabel);
    const normalizedTradeName = normalizeComparisonDescription(tradeName);
    const demolitionTask = /depose|retrait|demolition|protection/.test(normalizedTaskLabel);
    const finishTask = /retouche|finition|finitions|scellement|joints|seuils|raccords peripheriques/.test(normalizedTaskLabel);
    const adaptationTask = /preparation|etancheite|adaptation|mise a niveau|validation du circuit|gabarit|percements|ajustement des raccordements/.test(normalizedTaskLabel)
        || ["preparation", "etancheite", "electricite"].includes(normalizedTradeName);
    const reconstructionTask = /pose|installation|raccordement|mise en service|centrage|aplomb|fixation|coupes/.test(normalizedTaskLabel)
        || ["installation", "carrelage", "plomberie", "surfaces", "ebenisterie"].includes(normalizedTradeName);

    if (demolitionTask && changeType !== "added") {
        return "demolition";
    }

    if (finishTask && changeType === "removed") {
        return "finishes";
    }

    if (adaptationTask) {
        return "adaptation";
    }

    if (reconstructionTask && changeType !== "removed") {
        return "reconstruction";
    }

    if (finishTask) {
        return "finishes";
    }

    return changeType === "removed" ? "demolition" : "reconstruction";
}

function shouldIncludeRenovationTask(taskLabel = "", changeType = "replaced") {
    const normalizedTaskLabel = normalizeComparisonDescription(taskLabel);
    const demolitionTask = /depose|retrait|demolition|protection/.test(normalizedTaskLabel);
    const finishTask = /retouche|finition|finitions|scellement|joints|seuils|raccords peripheriques/.test(normalizedTaskLabel);
    const installTask = /pose|installation|raccordement|mise en service|fixation|centrage|aplomb|gabarit|coupes/.test(normalizedTaskLabel);

    if (changeType === "added") {
        return !demolitionTask;
    }

    if (changeType === "removed") {
        return demolitionTask || finishTask || /preparation/.test(normalizedTaskLabel);
    }

    return !(!finishTask && changeType === "removed" && installTask);
}

function buildTransitionLevelTasks(transition) {
    if (!transition || transition.kind === "partial") {
        return [];
    }

    if (transition.kind === "conversion") {
        return [
            {
                elementName: "Transition de piece",
                taskLabel: `Depose de l'ancien programme ${formatDetectedRoomType(transition.beforeRoomType)} et retour a un support pret a reconvertir`,
                tradeName: "Demolition et protection",
                hiddenWork: true,
                phaseKey: "demolition"
            },
            {
                elementName: "Transition de piece",
                taskLabel: `Adaptation plomberie, electricite et ventilation vers le nouveau programme ${formatDetectedRoomType(transition.afterRoomType)}`,
                tradeName: "Adaptation technique",
                hiddenWork: true,
                phaseKey: "adaptation"
            },
            {
                elementName: "Transition de piece",
                taskLabel: `Reconstruction du nouveau programme ${formatDetectedRoomType(transition.afterRoomType)} selon les equipements visibles a l'arrivee`,
                tradeName: "Reconstruction",
                hiddenWork: false,
                phaseKey: "reconstruction"
            },
            {
                elementName: "Transition de piece",
                taskLabel: "Finitions, scellements, essais et mise en service du nouveau programme", 
                tradeName: "Finition",
                hiddenWork: false,
                phaseKey: "finishes"
            }
        ];
    }

    return [
        {
            elementName: "Renovation complete",
            taskLabel: "Protection generale et demolition de la piece existante selon les postes visiblement remplaces",
            tradeName: "Demolition et protection",
            hiddenWork: true,
            phaseKey: "demolition"
        },
        {
            elementName: "Renovation complete",
            taskLabel: "Adaptation technique des supports, raccordements et points de service avant reconstruction",
            tradeName: "Adaptation technique",
            hiddenWork: true,
            phaseKey: "adaptation"
        },
        {
            elementName: "Renovation complete",
            taskLabel: "Reconstruction coordonnee des elements visibles de la piece finale",
            tradeName: "Reconstruction",
            hiddenWork: false,
            phaseKey: "reconstruction"
        },
        {
            elementName: "Renovation complete",
            taskLabel: "Finitions finales, ajustements visibles et mise en service des postes renoves",
            tradeName: "Finition",
            hiddenWork: false,
            phaseKey: "finishes"
        }
    ];
}

function buildPhaseBreakdown(tasks = []) {
    const orderedPhaseKeys = ["demolition", "adaptation", "reconstruction", "finishes"];

    return orderedPhaseKeys
        .map((phaseKey) => {
            const phaseTasks = tasks.filter((task) => task.phaseKey === phaseKey);

            if (phaseTasks.length === 0) {
                return null;
            }

            return {
                phaseKey,
                phaseLabel: RENOVATION_PHASE_LABELS[phaseKey],
                taskCount: phaseTasks.length,
                tasks: phaseTasks.map((task) => task.taskLabel)
            };
        })
        .filter(Boolean);
}

function buildRenovationScopePlan(roomKindOrOptions, changedElements = [], comparisons = []) {
    const options = roomKindOrOptions && typeof roomKindOrOptions === "object" && !Array.isArray(roomKindOrOptions)
        ? roomKindOrOptions
        : {
            roomKind: roomKindOrOptions,
            changedElements,
            comparisons
        };
    const transition = options.transition || classifyRenovationTransition({
        roomKind: options.roomKind,
        beforeRoomType: options.beforeRoomType || "unknown",
        afterRoomType: options.afterRoomType || "unknown",
        changedElements: options.changedElements || [],
        comparisons: options.comparisons || []
    });
    const effectiveRoomKind = transition.roomKind;
    const normalizedChangedElements = Array.from(new Set((Array.isArray(options.changedElements) ? options.changedElements : []).filter(Boolean)));
    const taskCatalog = RENOVATION_SCOPE_TASK_MAP[effectiveRoomKind] || {};
    const tasks = [];
    const assumptions = [];
    const comparisonEntries = Array.isArray(options.comparisons) ? options.comparisons : [];
    const comparisonByElement = new Map(comparisonEntries.map((entry) => [entry.element, entry]));

    normalizedChangedElements.forEach((elementName) => {
        const definition = taskCatalog[elementName];
        const changeType = getRenovationElementChangeType(comparisonByElement.get(elementName));

        if (!definition) {
            return;
        }

        (definition.assumptions || []).forEach((assumption) => assumptions.push(assumption));
        (definition.tasks || []).forEach((task) => {
            if (!shouldIncludeRenovationTask(task.taskLabel, changeType)) {
                return;
            }

            tasks.push({
                elementName,
                taskLabel: task.taskLabel,
                tradeName: task.tradeName,
                hiddenWork: Boolean(task.hiddenWork),
                phaseKey: inferRenovationTaskPhase(task.taskLabel, task.tradeName, changeType)
            });
        });
    });

    (RENOVATION_SCOPE_COMBINATION_RULES[effectiveRoomKind] || []).forEach((rule) => {
        if (rule.requiredElements.every((elementName) => normalizedChangedElements.includes(elementName))) {
            tasks.push({
                elementName: rule.requiredElements.join(" + "),
                taskLabel: rule.taskLabel,
                tradeName: rule.tradeName,
                hiddenWork: Boolean(rule.hiddenWork),
                phaseKey: inferRenovationTaskPhase(rule.taskLabel, rule.tradeName, "replaced")
            });
        }
    });

    buildTransitionLevelTasks(transition).forEach((task) => tasks.push(task));

    const uniqueTasks = Array.from(new Map(tasks.map((task) => [`${task.tradeName}-${task.taskLabel}`, task])).values());
    const hiddenWorkItems = uniqueTasks.filter((task) => task.hiddenWork).map((task) => task.taskLabel);
    const changedComparisonCount = Array.isArray(options.comparisons)
        ? options.comparisons.filter((entry) => entry && entry.changed).length
        : 0;
    const confidenceScore = Math.max(
        0.38,
        Math.min(
            0.92,
            0.8
            + (changedComparisonCount > 0 ? 0.04 : -0.06)
            - (hiddenWorkItems.length * 0.025)
            - ((effectiveRoomKind === "bathroom" && normalizedChangedElements.includes("Douche")) ? 0.05 : 0)
            - (transition.kind === "conversion" ? 0.12 : transition.kind === "complete" ? 0.06 : 0)
        )
    );
    const confidence = {
        score: Number(confidenceScore.toFixed(2)),
        label: confidenceScore >= 0.8
            ? "Confiance élevée"
            : confidenceScore >= 0.68
                ? "Confiance modérée"
                : "Confiance prudente",
        note: confidenceScore >= 0.8
            ? "Portée bien cadrée par les écarts visibles et les tâches déclenchées."
            : confidenceScore >= 0.68
                ? "Portée cohérente, avec quelques validations de chantier à prévoir."
                : transition.kind === "conversion"
                    ? "Conversion visible utile pour pré-soumission, mais validation chantier forte recommandée avant engagement final."
                    : "Portée utile pour pré-soumission, mais validation chantier recommandée avant engagement final."
    };
    const tradeBreakdown = Array.from(uniqueTasks.reduce((map, task) => {
        const currentEntry = map.get(task.tradeName) || {
            tradeName: task.tradeName,
            note: `A valider selon la portee finale relevee sur place pour ${task.tradeName.toLowerCase()}.`,
            taskCount: 0,
            hiddenWorkCount: 0,
            tasks: [],
            phases: []
        };

        currentEntry.taskCount += 1;
        currentEntry.hiddenWorkCount += task.hiddenWork ? 1 : 0;
        currentEntry.tasks.push(task.taskLabel);
        currentEntry.phases.push(task.phaseKey);
        map.set(task.tradeName, currentEntry);

        return map;
    }, new Map()).values());
    const phaseBreakdown = buildPhaseBreakdown(uniqueTasks);

    tradeBreakdown.forEach((trade) => {
        trade.phases = Array.from(new Set((trade.phases || []).filter(Boolean))).map((phaseKey) => RENOVATION_PHASE_LABELS[phaseKey] || phaseKey);
    });

    return {
        tasks: uniqueTasks,
        tradeBreakdown,
        phaseBreakdown,
        assumptions: Array.from(new Set(assumptions)),
        hiddenWorkItems,
        confidence,
        transition,
        summaryLine: uniqueTasks.length > 0
            ? `${transition.label}: ${uniqueTasks.length} tache(s) declenchee(s) sur ${phaseBreakdown.length} phase(s) et ${tradeBreakdown.length} corps de metier${hiddenWorkItems.length > 0 ? `, avec ${hiddenWorkItems.length} point(s) de vigilance cache(s)` : ""}.`
            : "Aucune tache structuree n'a pu etre etablie a partir des elements detectes."
    };
}

function buildRenovationTradeBreakdown(roomKind, changedElements = [], scopePlan = null) {
    if (scopePlan && Array.isArray(scopePlan.tradeBreakdown) && scopePlan.tradeBreakdown.length > 0) {
        return scopePlan.tradeBreakdown;
    }

    const tradeMap = getRenovationTradeMap(roomKind);
    const uniqueTrades = Array.from(new Set(
        (Array.isArray(changedElements) ? changedElements : [])
            .flatMap((elementName) => tradeMap[elementName] || [])
            .concat(["Gestion de chantier"])
    ));

    return uniqueTrades.map((tradeName) => ({
        tradeName,
        note: `A valider selon la portee finale relevee sur place pour ${tradeName.toLowerCase()}.`,
        taskCount: 0,
        hiddenWorkCount: 0,
        tasks: []
    }));
}

function buildRenovationSubmissionSummary({ roomKind, changedElements = [], comparisons = [], beforeRoomType = "unknown", afterRoomType = "unknown", scopePlan = null, plumbingRelocation = null, analysisMode = "before-after" }) {
    const roomLabel = roomKind === "bathroom" ? "salle de bain" : "cuisine";
    const narrativeContext = buildRenovationSubmissionNarrativeContext(analysisMode);
    const changedComparisonCount = Array.isArray(comparisons)
        ? comparisons.filter((entry) => entry?.changed).length
        : 0;
    const roomTransitionDetected = beforeRoomType !== "unknown"
        && afterRoomType !== "unknown"
        && beforeRoomType !== afterRoomType;

    return [
        `${narrativeContext.analysisLead} pour ${roomLabel}.`,
        roomTransitionDetected
            ? `Type detecte: ${formatDetectedRoomType(beforeRoomType)} cote source, ${formatDetectedRoomType(afterRoomType)} cote cible.`
            : "",
        scopePlan?.transition?.label ? `Classification de transformation: ${scopePlan.transition.label}. ${scopePlan.transition.summaryLine}` : "",
        changedElements.length > 0
            ? `${changedElements.length} element(s) modifies detectes: ${changedElements.join(", ")}.`
            : "Aucun element modifie clairement detecte.",
        scopePlan?.summaryLine || "",
        Array.isArray(scopePlan?.phaseBreakdown) && scopePlan.phaseBreakdown.length > 0
            ? `Phases logiques retenues: ${scopePlan.phaseBreakdown.map((phase) => phase.phaseLabel).join(", ")}.`
            : "",
        scopePlan?.confidence?.label ? `Niveau de confiance: ${scopePlan.confidence.label}. ${scopePlan.confidence.note}` : "",
        plumbingRelocation?.highlightLine || "",
        Array.isArray(scopePlan?.hiddenWorkItems) && scopePlan.hiddenWorkItems.length > 0
            ? `Points de vigilance a confirmer sur place: ${scopePlan.hiddenWorkItems.join(", ")}.`
            : "",
        changedComparisonCount > 0
            ? narrativeContext.comparisonSentence
            : narrativeContext.fallbackComparisonSentence
    ].join(" ");
}

function extractTextOutput(output) {
    if (typeof output === "string") {
        return output.trim();
    }

    if (Array.isArray(output)) {
        return output
            .map((item) => {
                if (typeof item === "string") {
                    return item;
                }

                if (item && typeof item === "object") {
                    if (typeof item.text === "string") {
                        return item.text;
                    }

                    if (typeof item.output === "string") {
                        return item.output;
                    }
                }

                return "";
            })
            .join("")
            .trim();
    }

    if (output && typeof output === "object") {
        if (typeof output.text === "string") {
            return output.text.trim();
        }

        if (typeof output.output === "string") {
            return output.output.trim();
        }
    }

    return "";
}

async function generateInteriorDesign(prompt, image, options = {}) {
    if (typeof prompt !== "string" || !prompt.trim()) {
        throw createHttpError(400, "prompt est requis.");
    }

    const replicate = await createReplicateClient();
    const hasBaseImage = typeof image === "string" && image.trim().length > 0;
    const trimmedImage = hasBaseImage ? image.trim() : null;
    const trimmedSourceLockImage = typeof options.sourceLockImage === "string" && options.sourceLockImage.trim().length > 0
        ? options.sourceLockImage.trim()
        : null;
    const trimmedReferenceImage = typeof options.referenceImage === "string" && options.referenceImage.trim().length > 0
        ? options.referenceImage.trim()
        : null;
    const hasConditioningImage = Boolean(trimmedImage || trimmedSourceLockImage || trimmedReferenceImage);
    const editImageSize = hasConditioningImage && options.optimizeForSpeed ? "1024x1024" : "2048x2048";
    const conditioningMaxEdge = options.optimizeForSpeed ? 1536 : 2048;
    const [downsampledImage, downsampledSourceLock, downsampledReference] = hasConditioningImage && options.optimizeForSpeed
        ? await Promise.all([
            trimmedImage ? downsampleConditioningImage(trimmedImage, conditioningMaxEdge) : null,
            trimmedSourceLockImage ? downsampleConditioningImage(trimmedSourceLockImage, conditioningMaxEdge) : null,
            trimmedReferenceImage ? downsampleConditioningImage(trimmedReferenceImage, conditioningMaxEdge) : null
        ])
        : [trimmedImage, trimmedSourceLockImage, trimmedReferenceImage];
    const modelSelection = getGenerationModelSelection({
        modelProfile: options.modelProfile,
        hasReferenceImage: hasConditioningImage,
        preferInteriorModel: true,
        qualityTier: options.qualityTier
    });
    const conditioningImages = buildEditConditioningImages(
        downsampledImage,
        downsampledReference,
        modelSelection.modelProfile === "nano" ? downsampledSourceLock : ""
    );
    const interiorModelIdentifier = modelSelection.primaryModelIdentifier;
    const fallbackModelIdentifiers = modelSelection.fallbackModelIdentifiers;
    let output;
    let resolvedModelIdentifier = interiorModelIdentifier;
    let imageDifferenceScore = null;
    let noOpRecoveryApplied = false;
    const modelInput = buildModelInput(interiorModelIdentifier, prompt.trim(), editImageSize, hasConditioningImage ? conditioningImages : null);

    console.log("[generateInteriorDesign] model=%s profile=%s conditioningImages=%d inputKeys=%s",
        interiorModelIdentifier, modelSelection.modelProfile, conditioningImages.length,
        Object.keys(modelInput).filter(k => k !== "prompt").join(","));

    try {
        output = await runReplicateModel(
            replicate,
            interiorModelIdentifier,
            modelInput
        );
        console.log("[generateInteriorDesign] output type=%s isArray=%s", typeof output, Array.isArray(output));
        if (output && typeof output === "object" && !Array.isArray(output)) {
            console.log("[generateInteriorDesign] output keys=%s hasUrl=%s hasHref=%s toString=%s",
                Object.keys(output).slice(0, 10).join(","),
                typeof output.url,
                typeof output.href,
                String(output).slice(0, 120));
        }
    } catch (error) {
        console.error("[generateInteriorDesign] ERROR model=%s message=%s", interiorModelIdentifier, error?.message?.slice(0, 300));
        const canFallback = shouldFallbackToDefaultModel(error) || isReplicateSensitiveContentError(error);

        if (!canFallback) {
            throw error;
        }

        let lastError = error;

        for (const fallbackModelIdentifier of fallbackModelIdentifiers) {
            if (fallbackModelIdentifier === interiorModelIdentifier) {
                continue;
            }

            try {
                output = await runReplicateModel(
                    replicate,
                    fallbackModelIdentifier,
                    buildModelInput(fallbackModelIdentifier, prompt.trim(), editImageSize, hasConditioningImage ? conditioningImages : null)
                );
                resolvedModelIdentifier = fallbackModelIdentifier;
                lastError = null;
                break;
            } catch (fallbackError) {
                lastError = fallbackError;
            }
        }

        if (lastError) {
            throw lastError;
        }
    }

    let imageUrl = await verifyImageUrl(await extractImageUrl(output));
    console.log("[generateInteriorDesign] extractedImageUrl=%s", imageUrl ? imageUrl.slice(0, 120) : "NULL");

    if (!imageUrl) {
        throw createHttpError(502, "Replicate n'a pas retourne d'URL d'image exploitable.", output);
    }

    if (shouldAttemptImageEditNoOpRecovery(options, hasBaseImage)) {
        try {
            imageDifferenceScore = await computeNormalizedImageDifference(trimmedImage, imageUrl);
        } catch {
            imageDifferenceScore = null;
        }

        if (typeof imageDifferenceScore === "number" && imageDifferenceScore <= getInpaintNoOpDifferenceThreshold()) {
            // To stay within the 10-40s target wall clock, we only retry once
            // on the same primary model with a stronger recovery prompt rather
            // than looping through the full fallback chain.
            const recoveryPrompt = buildNoOpRecoveryEditPrompt(prompt);
            let recoveredOutput = null;
            let recoveredModelIdentifier = resolvedModelIdentifier;
            let recoveredError = null;

            try {
                recoveredOutput = await runReplicateModel(
                    replicate,
                    resolvedModelIdentifier,
                    buildModelInput(resolvedModelIdentifier, recoveryPrompt, editImageSize, hasConditioningImage ? conditioningImages : null)
                );
            } catch (error) {
                recoveredError = error;
            }

            if (recoveredError) {
                throw recoveredError;
            }

            const recoveredImageUrl = await verifyImageUrl(await extractImageUrl(recoveredOutput));

            if (!recoveredImageUrl) {
                throw createHttpError(502, "La relance automatique n'a pas retourne d'image exploitable pour l'edition.", recoveredOutput);
            }

            let recoveredDifferenceScore = null;

            try {
                recoveredDifferenceScore = await computeNormalizedImageDifference(trimmedImage, recoveredImageUrl);
            } catch {
                recoveredDifferenceScore = null;
            }

            if (typeof recoveredDifferenceScore === "number" && recoveredDifferenceScore <= getInpaintNoOpDifferenceThreshold()) {
                throw createHttpError(
                    422,
                    "Aucune modification visible n'a ete produite. Le systeme a deja relance avec des instructions plus fortes. Essaie une demande plus precise ou cible un seul element bien visible.",
                    {
                        providerCode: "edit_no_visible_change",
                        imageDifferenceScore,
                        recoveredDifferenceScore
                    }
                );
            }

            output = recoveredOutput;
            resolvedModelIdentifier = recoveredModelIdentifier;
            imageUrl = recoveredImageUrl;
            imageDifferenceScore = recoveredDifferenceScore;
            noOpRecoveryApplied = true;
        }
    }

    const normalizedOutput = await normalizeEditedImageToSource(imageUrl, trimmedImage);

    if (normalizedOutput.normalized) {
        imageUrl = normalizedOutput.imageUrl;
    }

    imageUrl = await upscaleGeneratedImage(imageUrl, options.qualityTier);

    return {
        imageUrl,
        output,
        modelIdentifier: resolvedModelIdentifier,
        provider: "replicate",
        modelProfile: modelSelection.modelProfile,
        conditioningImageCount: conditioningImages.length,
        width: normalizedOutput.width || null,
        height: normalizedOutput.height || null,
        type: normalizedOutput.type || "",
        imageDifferenceScore,
        noOpRecoveryApplied
    };
}

async function upscaleGeneratedImage(imageUrl, qualityTier) {
    // The finish-pass upscaler sharpens textures (wood grain, quartz, tile
    // joints) after a retouche/inpaint. To keep latency under 40s, it now
    // only runs when the user explicitly opts into Superior quality, OR when
    // an env override forces it on. Defaults to Clarity Upscaler unless
    // explicitly disabled. Two override paths are supported:
    //   - REPLICATE_UPSCALER_MODEL / REPLICATE_UPSCALER_ENABLED (legacy)
    //   - REPLICATE_FINISH_UPSCALE_MODEL / REPLICATE_FINISH_UPSCALE_ENABLED (new)
    const legacyDisabled = process.env.REPLICATE_UPSCALER_ENABLED === "false";
    const newDisabled = process.env.REPLICATE_FINISH_UPSCALE_ENABLED === "false";

    if (legacyDisabled || newDisabled) {
        return imageUrl;
    }

    const isSuperior = String(qualityTier || "").trim().toLowerCase() === "superior";

    if (!isSuperior) {
        return imageUrl;
    }

    const upscalerModel = (
        process.env.REPLICATE_UPSCALER_MODEL
        || process.env.REPLICATE_FINISH_UPSCALE_MODEL
        || "philz1337x/clarity-upscaler"
    ).trim();

    if (!upscalerModel) {
        return imageUrl;
    }

    try {
        const replicate = await createReplicateClient();
        const scale = Math.max(2, Math.min(4, Number(process.env.REPLICATE_UPSCALER_SCALE) || 2));
        const output = await runReplicateModel(replicate, upscalerModel, { image: imageUrl, scale });
        const upscaledUrl = await verifyImageUrl(await extractImageUrl(output));

        if (upscaledUrl) {
            console.log("[upscaleGeneratedImage] success model=%s scale=%dx", upscalerModel, scale);
            return upscaledUrl;
        }
    } catch (err) {
        console.warn("[upscaleGeneratedImage] skipped — upscaler failed:", err?.message?.slice(0, 200));
    }

    return imageUrl;
}

async function generateImage(payload) {
    const replicate = await createReplicateClient();
    const prompt = buildPromptFromPayload(payload);
    const hasReferenceImage = Boolean(payload.referenceImage?.dataUrl);
    const modelSelection = getGenerationModelSelection({
        modelProfile: payload.modelProfile,
        hasReferenceImage,
        preferInteriorModel: false,
        qualityTier: payload.qualityTier
    });
    const modelIdentifier = modelSelection.primaryModelIdentifier;
    const fallbackModelIdentifiers = modelSelection.fallbackModelIdentifiers;
    let output;
    let resolvedModelIdentifier = modelIdentifier;

    try {
        output = await runReplicateModel(
            replicate,
            modelIdentifier,
            buildModelInput(modelIdentifier, prompt, payload.imageSize, hasReferenceImage ? payload.referenceImage.dataUrl : null)
        );
    } catch (error) {
        if (!shouldFallbackToDefaultModel(error)) {
            throw error;
        }

        let lastError = error;

        for (const fallbackModelIdentifier of fallbackModelIdentifiers) {
            if (fallbackModelIdentifier === modelIdentifier) {
                continue;
            }

            try {
                output = await runReplicateModel(
                    replicate,
                    fallbackModelIdentifier,
                    buildModelInput(fallbackModelIdentifier, prompt, payload.imageSize, hasReferenceImage ? payload.referenceImage.dataUrl : null)
                );
                resolvedModelIdentifier = fallbackModelIdentifier;
                lastError = null;
                break;
            } catch (fallbackError) {
                lastError = fallbackError;
            }
        }

        if (lastError) {
            throw lastError;
        }
    }

    const imageUrl = await verifyImageUrl(await extractImageUrl(output));

    if (!imageUrl) {
        throw createHttpError(502, "Replicate n'a pas retourne d'URL d'image exploitable.", output);
    }

    const finalImageUrl = await upscaleGeneratedImage(imageUrl);

    return {
        prompt,
        output,
        imageUrl: finalImageUrl,
        modelIdentifier: resolvedModelIdentifier,
        provider: "replicate",
        modelProfile: modelSelection.modelProfile
    };
}

async function inpaintImage(payload) {
    const replicate = await createReplicateClient();
    const modelSelection = getInpaintModelSelection({
        modelProfile: payload?.modelProfile,
        targetElement: payload?.targetElement
    });
    const primaryModelIdentifier = modelSelection.primaryModelIdentifier;
    const fallbackModelIdentifiers = modelSelection.fallbackModelIdentifiers;
    const defaultAttemptModelIdentifiers = Array.from(new Set([
        primaryModelIdentifier,
        ...fallbackModelIdentifiers.filter((candidate) => candidate !== primaryModelIdentifier)
    ]));

    try {
        console.log(
            "[inpaint-debug] target=%s model=%s hasImage=%s hasMask=%s promptHead=%s",
            payload?.targetElement || "?",
            primaryModelIdentifier,
            Boolean(payload?.image?.source),
            Boolean(payload?.mask?.source),
            String(payload?.prompt || "").slice(0, 220).replace(/\s+/g, " ")
        );
    } catch (logError) {
        // best-effort logging only
    }
    let modelIdentifier = primaryModelIdentifier;
    let output;
    let referenceImageApplied = false;
    let referenceImageField = "";
    let sensitiveRetryApplied = false;
    let sensitiveRetryPromptApplied = false;
    let noOpRecoveryApplied = false;
    let imageDifferenceScore = null;

    try {
        const result = await runInpaintAcrossModels(replicate, defaultAttemptModelIdentifiers, payload);
        output = result.output;
        modelIdentifier = result.modelIdentifier;
        referenceImageApplied = result.referenceImageApplied;
        referenceImageField = result.referenceImageField || "";
    } catch (error) {
        if (isReplicateSensitiveContentError(error)) {
            const sensitivePayload = buildSensitiveRetryInpaintPayload(payload);
            const sensitiveFallbackModelIdentifiers = getSensitiveInpaintFallbackModelIdentifiers(primaryModelIdentifier)
                .filter((candidate) => !defaultAttemptModelIdentifiers.includes(candidate));
            const sensitiveAttemptModelIdentifiers = Array.from(new Set([
                ...sensitiveFallbackModelIdentifiers,
                ...defaultAttemptModelIdentifiers
            ]));

            try {
                const retryResult = await runInpaintAcrossModels(replicate, sensitiveAttemptModelIdentifiers, sensitivePayload);
                output = retryResult.output;
                modelIdentifier = retryResult.modelIdentifier;
                referenceImageApplied = retryResult.referenceImageApplied;
                referenceImageField = retryResult.referenceImageField || "";
                sensitiveRetryApplied = true;
                sensitiveRetryPromptApplied = true;
            } catch (retryError) {
                if (isReplicateSensitiveContentError(retryError)) {
                    throw createHttpError(
                        422,
                        "Le fournisseur d'inpainting a bloque cette image comme contenu sensible. Le systeme a deja retente avec un prompt et un modele plus prudents. Essaie une photo plus recadree sur le lavabo ou masque les zones ambigues autour du robinet.",
                        {
                            providerCode: "replicate_sensitive_e005",
                            originalError: String(error?.message || ""),
                            retryError: String(retryError?.message || "")
                        }
                    );
                }

                throw retryError;
            }

        } else if (shouldFallbackToDefaultModel(error)) {
            let lastError = error;

            for (const fallbackModelIdentifier of fallbackModelIdentifiers) {
                if (fallbackModelIdentifier === primaryModelIdentifier) {
                    continue;
                }

                try {
                    const inputBuildResult = buildInpaintInput(fallbackModelIdentifier, payload);
                    output = await runReplicateModel(replicate, fallbackModelIdentifier, inputBuildResult.input);
                    modelIdentifier = fallbackModelIdentifier;
                    referenceImageApplied = Boolean(inputBuildResult.referenceImageApplied);
                    referenceImageField = inputBuildResult.referenceImageField || "";
                    lastError = null;
                    break;
                } catch (fallbackError) {
                    lastError = fallbackError;
                }
            }

            if (lastError) {
                throw lastError;
            }
        } else {
            throw error;
        }
    }

    let baseImageUrl = await verifyImageUrl(await extractImageUrl(output));

    if (!baseImageUrl) {
        throw createHttpError(502, "Replicate n'a pas retourne d'URL d'image exploitable pour l'inpainting.", output);
    }

    if (shouldAttemptNoOpRecovery(payload)) {
        try {
            imageDifferenceScore = await computeNormalizedImageDifference(payload?.image?.source, baseImageUrl);
        } catch (error) {
            imageDifferenceScore = null;
        }

        if (typeof imageDifferenceScore === "number" && imageDifferenceScore <= getInpaintNoOpDifferenceThreshold()) {
            const recoveryPayload = buildNoOpRecoveryInpaintPayload(payload);
            const recoveryModelIdentifiers = Array.from(new Set([
                modelIdentifier,
                ...getSensitiveInpaintFallbackModelIdentifiers(primaryModelIdentifier),
                ...defaultAttemptModelIdentifiers
            ].filter(Boolean)));
            const recoveryResult = await runInpaintAcrossModels(replicate, recoveryModelIdentifiers, recoveryPayload);
            const recoveredImageUrl = await verifyImageUrl(await extractImageUrl(recoveryResult.output));

            if (!recoveredImageUrl) {
                throw createHttpError(502, "La relance automatique n'a pas retourne d'image exploitable pour l'inpainting.", recoveryResult.output);
            }

            let recoveredDifferenceScore = null;

            try {
                recoveredDifferenceScore = await computeNormalizedImageDifference(payload?.image?.source, recoveredImageUrl);
            } catch (error) {
                recoveredDifferenceScore = null;
            }

            if (typeof recoveredDifferenceScore === "number" && recoveredDifferenceScore <= getInpaintNoOpDifferenceThreshold()) {
                throw createHttpError(
                    422,
                    "Aucune modification visible n'a ete produite sur la robinetterie. Le systeme a deja relance avec des instructions plus fortes. Essaie une photo plus rapprochee du lavabo ou ajoute temporairement un masque manuel de secours.",
                    {
                        providerCode: "inpaint_no_visible_change",
                        imageDifferenceScore,
                        recoveredDifferenceScore
                    }
                );
            }

            output = recoveryResult.output;
            modelIdentifier = recoveryResult.modelIdentifier;
            referenceImageApplied = recoveryResult.referenceImageApplied;
            referenceImageField = recoveryResult.referenceImageField || "";
            baseImageUrl = recoveredImageUrl;
            imageDifferenceScore = recoveredDifferenceScore;
            noOpRecoveryApplied = true;
        }
    }

    const refinementResult = shouldRunInpaintReferenceRefinement(payload, referenceImageApplied)
        ? await refineInpaintResultWithReferenceImage(replicate, baseImageUrl, payload)
        : {
            imageUrl: baseImageUrl,
            applied: false,
            modelIdentifier: "",
            literalGuideApplied: false,
            errorMessage: ""
        };

    const normalizedOutput = await normalizeEditedImageToSource(refinementResult.imageUrl, payload?.image);
    const finalImageUrl = normalizedOutput.normalized ? normalizedOutput.imageUrl : refinementResult.imageUrl;

    return {
        imageUrl: finalImageUrl,
        baseImageUrl,
        output,
        modelIdentifier,
        modelProfile: modelSelection.modelProfile,
        referenceImageApplied,
        referenceImageField,
        sensitiveRetryApplied,
        sensitiveRetryPromptApplied,
        noOpRecoveryApplied,
        imageDifferenceScore,
        width: normalizedOutput.width || null,
        height: normalizedOutput.height || null,
        type: normalizedOutput.type || "",
        normalizationReason: normalizedOutput.reason || "",
        referenceRefinementApplied: Boolean(refinementResult.applied),
        referenceRefinementModelIdentifier: refinementResult.modelIdentifier || "",
        referenceLiteralGuideApplied: Boolean(refinementResult.literalGuideApplied),
        referenceRefinementError: refinementResult.errorMessage || ""
    };
}

const {
    analyzePhoto,
    analyzeProductReference,
    analyzeMaterialBoard,
    hasStructuredVisionContent
} = createVisionWorkflowService({
    buildHtmlOnlyProductReferenceMetadata,
    buildLegacyPhotoAnalysisText,
    buildMaterialBoardFromStructuredAnalysis,
    buildMaterialBoardImageInput,
    buildStructuredMaterialBoardPrompt,
    buildStructuredPhotoAnalysisPrompt,
    buildStructuredProductReferencePrompt,
    buildUrlOnlyProductReferenceMetadata,
    buildVisionInput,
    createHttpError,
    createReplicateClient,
    extractTextOutput,
    fetchProductReferencePageMetadata,
    finalizeProductReference,
    getMaterialBoardTrackedElements,
    getPreferredVisionProvider,
    getProductReferenceAnalysisTimeoutMs,
    getVisionAnalysisModelIdentifier,
    getVisionRoutingSummary,
    getVisionModelIdentifier,
    areVisionFallbacksEnabled,
    isAbsentElementDescription,
    mergeStructuredVisionResults,
    normalizeRoomType,
    normalizeStructuredProductReferenceResult,
    parseElementChecklist,
    requestStructuredProductReferenceAnalysis,
    requestStructuredVisionAnalysis,
    requestStructuredVisionPrecisionAudit,
    runReplicateModel
});

function getValidationSeverityWeight(status = "verified") {
    if (status === "review") {
        return 3;
    }

    if (status === "caution") {
        return 2;
    }

    return 1;
}

function combineVisionValidations(validations = []) {
    const normalizedValidations = (Array.isArray(validations) ? validations : []).filter((validation) => validation && typeof validation === "object");

    if (normalizedValidations.length === 0) {
        return null;
    }

    const status = normalizedValidations
        .map((validation) => validation.status || "verified")
        .sort((left, right) => getValidationSeverityWeight(right) - getValidationSeverityWeight(left))[0] || "verified";
    const costReadiness = normalizedValidations.some((validation) => validation.costReadiness === "manual-validation")
        ? "manual-validation"
        : normalizedValidations.some((validation) => validation.costReadiness === "review-before-pricing")
            ? "review-before-pricing"
            : "ready";

    return {
        status,
        costReadiness,
        issues: normalizedValidations.flatMap((validation) => Array.isArray(validation.issues) ? validation.issues : []),
        costGuardrails: normalizedValidations.flatMap((validation) => Array.isArray(validation.costGuardrails) ? validation.costGuardrails : []),
        summary: status === "review"
            ? "Certaines lectures visuelles sont contradictoires et demandent une validation manuelle avant usage métier."
            : costReadiness === "manual-validation"
                ? "Les lectures visuelles sont utiles, mais certaines données coût-matière doivent être confirmées manuellement."
                : "Les lectures visuelles sont cohérentes pour guider le dossier."
    };
}

async function estimatePhotoDepth(payload) {
    const imageSource = payload?.image?.source;

    if (!imageSource) {
        throw createHttpError(400, "L'image source est requise pour estimer une profondeur 3D.");
    }

    const replicate = await createReplicateClient();
    const modelIdentifier = getPhotoDepthModelIdentifier();
    const output = await runReplicateModel(replicate, modelIdentifier, {
        image: resolveReplicateFileInput(imageSource)
    });
    const depthImageUrl = await verifyImageUrl(await extractImageUrl(output));

    if (!depthImageUrl) {
        throw createHttpError(502, "Le modele de profondeur n'a pas retourne d'image exploitable.", output);
    }

    return {
        depthImageUrl,
        modelIdentifier,
        provider: "replicate"
    };
}

async function renderPlan3D(payload) {
    const planImageSource = payload?.planImage?.source;

    if (!planImageSource) {
        throw createHttpError(400, "L'image du plan 3D est requise.");
    }

    // Accept both legacy `materialPhoto` and explicit `afterPhoto`.
    const afterPhotoSource = payload?.afterPhoto?.source || payload?.materialPhoto?.source || null;
    const providedMaterialBoard = Array.isArray(payload?.materialBoard) ? payload.materialBoard : [];
    const providedAnalyzedBoard = Array.isArray(payload?.analyzedMaterialBoard) ? payload.analyzedMaterialBoard : [];

    // Step 1: Build a rich material description.
    // Priority: caller-provided board (already analyzed) > on-the-fly extraction from afterPhoto.
    let materialDescription = "";
    const combinedBoard = [...providedAnalyzedBoard, ...providedMaterialBoard]
        .filter((entry) => entry && entry.categoryName && entry.value);

    if (combinedBoard.length > 0) {
        const seen = new Set();
        const lines = [];
        for (const entry of combinedBoard) {
            const key = String(entry.categoryName).trim().toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            const detailParts = [
                entry.material,
                entry.color,
                entry.finish,
                entry.format,
                entry.pattern,
                entry.style
            ].filter(Boolean).join(" ");
            const valueText = String(entry.value || "").trim();
            const fragment = detailParts && !valueText.toLowerCase().includes(detailParts.split(" ")[0]?.toLowerCase() || "")
                ? `${entry.categoryName}: ${valueText} (${detailParts})`
                : `${entry.categoryName}: ${valueText}`;
            lines.push(fragment);
        }
        materialDescription = lines.join("; ");
    } else if (afterPhotoSource) {
        try {
            const visionProvider = process.env.VISION_ANALYSIS_PROVIDER || "gemini";
            const modelIdentifier = visionProvider === "gemini"
                ? (process.env.GEMINI_VISION_MODEL || "gemini-2.0-flash")
                : (process.env.ANTHROPIC_VISION_MODEL || "claude-3-5-haiku-20241022");

            const extractionPrompt = `Analyze this interior photo and describe the materials visible on the walls, floor, and ceiling. Be concise and specific. Return a JSON object with keys: "wallMaterial" (e.g. "12x24 gray matte ceramic tile"), "floorMaterial" (e.g. "natural oak hardwood"), "ceilingMaterial" (e.g. "white smooth plaster"), and "accentNotes" (any notable feature like a kitchen backsplash or accent wall). Keep each value under 20 words.`;

            const rawText = visionProvider === "gemini"
                ? await callGeminiVisionJson({ modelIdentifier, prompt: extractionPrompt, imageSource: afterPhotoSource })
                : null;

            if (rawText) {
                const parsed = JSON.parse(rawText);
                const parts = [
                    parsed.wallMaterial && `walls: ${parsed.wallMaterial}`,
                    parsed.floorMaterial && `floor: ${parsed.floorMaterial}`,
                    parsed.ceilingMaterial && `ceiling: ${parsed.ceilingMaterial}`,
                    parsed.accentNotes && `accents: ${parsed.accentNotes}`
                ].filter(Boolean);
                materialDescription = parts.join(", ");
            }
        } catch (_err) {
            console.warn("[renderPlan3D] material extraction failed, using generic prompt");
        }
    }

    // Step 2: Build prompt. When an afterPhoto is provided, frame it as the
    // exact style/material reference; the plan stays as the geometry anchor.
    const roomKind = typeof payload.roomKind === "string" && payload.roomKind.trim() ? payload.roomKind.trim() : "interior room";
    const materialClause = materialDescription
        ? `Apply these exact materials and finishes from the renovation analysis: ${materialDescription}.`
        : "Use modern neutral materials: light wood floor, white walls, soft daylight.";

    const renderPrompt = afterPhotoSource
        ? `Photorealistic interior render of a ${roomKind}. Image 1 is the planner 3D snapshot — preserve its geometry exactly: walls, openings, fixture positions, camera angle, vanishing points and proportions must stay identical. Image 2 is the renovation reference photo — copy its colours, materials, finishes, lighting mood, and atmosphere onto image 1's geometry. ${materialClause} Natural daylight, soft shadows, 35mm lens, magazine-quality interior photography, no people, clean composition. The result must look like image 1's exact floor plan rendered in image 2's style.`
        : `Photorealistic architectural interior render of a ${roomKind}. ${materialClause} Natural daylight from windows, soft shadows, 35mm lens, high-end real estate photography, no people, clean composition, professional staging. The image should look like a magazine-quality render of this exact floor plan geometry.`;

    // Step 3: Pick model. Allow PLAN_RENDER_MODEL override (default to whatever
    // the existing img2img pipeline uses).
    const replicate = await createReplicateClient();
    const modelIdentifier = (typeof process.env.PLAN_RENDER_MODEL === "string" && process.env.PLAN_RENDER_MODEL.trim())
        || getImageToImageModelIdentifier();

    // Step 4: Build conditioning. With Gemini Flash Image / Flux 2 Pro, both
    // images are sent; older single-input models only get the plan.
    const planImageInput = resolveReplicateFileInput(planImageSource);
    const conditioningImages = [planImageInput];
    if (afterPhotoSource) {
        const supportsMultiRef = isGeminiFlashImageModel(modelIdentifier) || isFlux2ProModel(modelIdentifier);
        if (supportsMultiRef) {
            conditioningImages.push(resolveReplicateFileInput(afterPhotoSource));
        }
    }

    const editImageSize = "1024x1024";
    const modelInput = buildModelInput(modelIdentifier, renderPrompt, editImageSize, conditioningImages);

    console.log("[renderPlan3D] model=%s roomKind=%s hasMaterials=%s hasAfterPhoto=%s refs=%d",
        modelIdentifier, roomKind, Boolean(materialDescription), Boolean(afterPhotoSource), conditioningImages.length);

    const output = await runReplicateModel(replicate, modelIdentifier, modelInput);
    const renderedImageUrl = await verifyImageUrl(await extractImageUrl(output));

    if (!renderedImageUrl) {
        throw createHttpError(502, "Le modele de rendu n'a pas retourne d'image exploitable.", output);
    }

    return {
        renderedImageUrl,
        materialDescription,
        renderPrompt,
        modelIdentifier,
        provider: "replicate"
    };
}

const SAM_ELEMENT_PROMPTS = {
    comptoirs: "kitchen countertop, counter surface, quartz countertop, granite countertop",
    "comptoir lavabo": "bathroom vanity countertop, vanity top, bathroom counter",
    dosseret: "kitchen backsplash, backsplash tiles",
    armoires: "kitchen cabinets, cabinet doors, upper cabinets, lower cabinets",
    plancher: "floor, flooring, floor tiles",
    "tuiles murales": "bathroom wall tiles, wall tile, ceramic wall tile",
    douche: "shower, shower stall, shower enclosure",
    "meuble lavabo": "bathroom vanity cabinet, vanity unit",
    robinetterie: "kitchen faucet, bathroom faucet, faucet fixture",
    bain: "bathtub, freestanding tub",
    hotte: "range hood, kitchen hood vent",
    evier: "kitchen sink, undermount sink"
};

async function segmentRoomElement({ image, targetElement, roomKind = "kitchen" }) {
    const modelId = (process.env.REPLICATE_SAM_MODEL || "tmappdev/lang-segment-anything").trim();

    if (!modelId) {
        throw createHttpError(503, "Aucun modèle de segmentation configuré (REPLICATE_SAM_MODEL).");
    }

    const normalizedTarget = normalizeTextureGuideTarget(String(targetElement || "").trim());
    const textPrompt = SAM_ELEMENT_PROMPTS[normalizedTarget] || normalizedTarget || "object";

    console.log("[segmentRoomElement] target=%s roomKind=%s prompt=%s model=%s", normalizedTarget, roomKind, textPrompt, modelId);

    const replicate = await createReplicateClient();
    const output = await runReplicateModel(replicate, modelId, {
        image: resolveReplicateFileInput(image),
        text_prompt: textPrompt
    });

    const maskUrl = typeof output === "string" ? output : await extractImageUrl(output);

    if (!maskUrl) {
        throw createHttpError(502, "Le modèle de segmentation n'a pas retourné d'image de masque.");
    }

    console.log("[segmentRoomElement] mask url=%s", maskUrl.slice(0, 120));

    const response = await axios.get(maskUrl, { responseType: "arraybuffer", timeout: 30000 });
    const base64 = Buffer.from(response.data).toString("base64");
    const contentType = response.headers["content-type"] || "image/png";

    return {
        maskDataUrl: `data:${contentType};base64,${base64}`,
        maskUrl
    };
}

async function localizeTargetElement(payload) {
    const promptAttempts = getTargetLocalizationPromptAttempts(payload);
    let lastAttempt = null;

    for (const prompt of promptAttempts) {
        const visionResult = await requestRawVisionJson({
            payload,
            prompt
        });
        const localization = normalizeTargetLocalizationResult(visionResult.rawText, payload);

        lastAttempt = {
            visionResult,
            localization
        };

        if (localization.found && localization.box && localization.anchorPoint) {
            return {
                localization,
                modelIdentifier: visionResult.modelIdentifier,
                provider: visionResult.provider,
                output: visionResult.rawText
            };
        }
    }

    throw createHttpError(
        422,
        lastAttempt?.localization?.notFoundReason || `Impossible de localiser ${String(payload.targetElement || "la cible").toLowerCase()} automatiquement dans la photo.`
    );
}

async function comparePhotos(payload) {
    let beforeStructuredAnalysis = null;
    let afterStructuredAnalysis = null;

    try {
        const comparisonNote = payload.requestText || "";
        [beforeStructuredAnalysis, afterStructuredAnalysis] = await Promise.all([
            requestStructuredVisionAnalysis({
                payload: {
                    image: payload.originalImage,
                    roomKind: payload.roomKind,
                    note: comparisonNote
                },
                analysisKind: "comparison-before",
                taskKind: "photo-comparison",
                prompt: buildStructuredComparisonPrompt({
                    image: payload.originalImage,
                    roomKind: payload.roomKind,
                    note: comparisonNote
                })
            }),
            requestStructuredVisionAnalysis({
                payload: {
                    image: payload.generatedImage,
                    roomKind: payload.roomKind,
                    note: comparisonNote
                },
                analysisKind: "comparison-after",
                taskKind: "photo-comparison",
                prompt: buildStructuredComparisonPrompt({
                    image: payload.generatedImage,
                    roomKind: payload.roomKind,
                    note: comparisonNote
                })
            })
        ]);

        if (hasStructuredVisionContent(beforeStructuredAnalysis.normalizedResult) && hasStructuredVisionContent(afterStructuredAnalysis.normalizedResult)) {
            // --- Hybrid path: try Claude joint comparison first ---
            if (process.env.ANTHROPIC_API_KEY) {
                try {
                    const claudeComparison = await callClaudeJointComparison({
                        beforeImage: payload.originalImage,
                        afterImage: payload.generatedImage,
                        beforeInventory: beforeStructuredAnalysis.normalizedResult,
                        afterInventory: afterStructuredAnalysis.normalizedResult,
                        roomKind: payload.roomKind
                    });

                    return {
                        ...claudeComparison,
                        detectedRoomTypes: {
                            before: beforeStructuredAnalysis.normalizedResult.roomType,
                            after: afterStructuredAnalysis.normalizedResult.roomType
                        },
                        beforeAnalysis: buildLegacyPhotoAnalysisText(beforeStructuredAnalysis.normalizedResult),
                        afterAnalysis: buildLegacyPhotoAnalysisText(afterStructuredAnalysis.normalizedResult),
                        modelIdentifier: `${afterStructuredAnalysis.modelIdentifier}+${getAnthropicVisionModelIdentifier()}`,
                        provider: `${afterStructuredAnalysis.provider}+anthropic`,
                        comparisonMethod: "claude-joint",
                        validation: combineVisionValidations([beforeStructuredAnalysis.validation, afterStructuredAnalysis.validation]),
                        structured: {
                            before: beforeStructuredAnalysis.normalizedResult,
                            after: afterStructuredAnalysis.normalizedResult
                        }
                    };
                } catch (claudeError) {
                    console.warn("Claude joint comparison failed, falling back to heuristic comparison:", claudeError?.message || claudeError);
                }
            }

            // --- Heuristic fallback: JS-side comparison ---
            const comparison = compareStructuredAnalyses(
                beforeStructuredAnalysis.normalizedResult,
                afterStructuredAnalysis.normalizedResult,
                payload.roomKind
            );

            return {
                ...comparison,
                detectedRoomTypes: {
                    before: beforeStructuredAnalysis.normalizedResult.roomType,
                    after: afterStructuredAnalysis.normalizedResult.roomType
                },
                beforeAnalysis: buildLegacyPhotoAnalysisText(beforeStructuredAnalysis.normalizedResult),
                afterAnalysis: buildLegacyPhotoAnalysisText(afterStructuredAnalysis.normalizedResult),
                modelIdentifier: afterStructuredAnalysis.modelIdentifier,
                provider: afterStructuredAnalysis.provider,
                comparisonMethod: "heuristic-fallback",
                validation: combineVisionValidations([beforeStructuredAnalysis.validation, afterStructuredAnalysis.validation]),
                structured: {
                    before: beforeStructuredAnalysis.normalizedResult,
                    after: afterStructuredAnalysis.normalizedResult
                }
            };
        }
    } catch (error) {
        const provider = getPreferredVisionProvider("photo-comparison");

        if (provider !== "replicate") {
            if (!areVisionFallbacksEnabled()) {
                throw error;
            }

            console.warn(`Structured comparison fallback triggered for provider ${provider}:`, error?.message || error);
        } else {
            throw error;
        }
    }

    const replicate = await createReplicateClient();
    const modelIdentifier = getVisionModelIdentifier();
    const trackedElements = getAllComparisonTrackedElements();
    const [beforeOutput, afterOutput] = await Promise.all([
        runReplicateModel(replicate, modelIdentifier, buildComparisonImageInput(modelIdentifier, {
            image: payload.originalImage,
            roomKind: payload.roomKind,
            requestText: payload.requestText
        })),
        runReplicateModel(replicate, modelIdentifier, buildComparisonImageInput(modelIdentifier, {
            image: payload.generatedImage,
            roomKind: payload.roomKind,
            requestText: payload.requestText
        }))
    ]);
    const beforeAnalysis = extractTextOutput(beforeOutput);
    const afterAnalysis = extractTextOutput(afterOutput);

    if (!beforeAnalysis || !afterAnalysis) {
        throw createHttpError(502, "Le modele vision n'a pas retourne d'analyse exploitable pour comparer les images.");
    }

    const beforeMap = parseElementChecklist(beforeAnalysis, payload.roomKind, trackedElements);
    const afterMap = parseElementChecklist(afterAnalysis, payload.roomKind, trackedElements);
    const detectedBeforeRoomType = inferFallbackComparisonRoomType({
        analysisText: beforeAnalysis,
        elementMap: beforeMap,
        fallbackRoomKind: payload.roomKind
    });
    const detectedAfterRoomType = inferFallbackComparisonRoomType({
        analysisText: afterAnalysis,
        elementMap: afterMap,
        fallbackRoomKind: payload.roomKind
    });
    const comparison = compareElementMaps(beforeMap, afterMap, payload.roomKind, trackedElements);

    return {
        ...comparison,
        detectedRoomTypes: {
            before: detectedBeforeRoomType,
            after: detectedAfterRoomType
        },
        beforeAnalysis,
        afterAnalysis,
        modelIdentifier,
        provider: "replicate",
        comparisonMethod: "replicate-legacy"
    };
}

function buildSubmissionMaterialBoardResultFromComparison(comparison, roomKind) {
    const afterStructuredResult = comparison?.structured?.after;

    if (!hasStructuredVisionContent(afterStructuredResult)) {
        return null;
    }

    const detectedRoomKind = normalizeRoomType(afterStructuredResult.roomType, roomKind) === "bathroom"
        ? "bathroom"
        : "kitchen";
    const materialBoard = buildMaterialBoardFromStructuredAnalysis(afterStructuredResult, roomKind, {
        detectedRoomKind
    });

    if (!Array.isArray(materialBoard) || materialBoard.length === 0) {
        return null;
    }

    return {
        materialBoard,
        analysis: String(comparison?.afterAnalysis || "").trim() || buildLegacyPhotoAnalysisText(afterStructuredResult),
        modelIdentifier: comparison?.modelIdentifier || "",
        provider: comparison?.provider || "",
        validation: comparison?.validation || afterStructuredResult.validation || null,
        structured: afterStructuredResult,
        detectedRoomKind
    };
}

async function analyzeRenovationSubmission(payload) {
    const analysisMode = normalizeRenovationSubmissionAnalysisMode(payload.analysisMode);
    const targetComparisonImage = analysisMode === "inspiration-estimate"
        ? (payload.inspirationImage || payload.afterImage)
        : payload.afterImage;
    const planningContext = buildSubmissionPlanningContext(payload);
    const comparison = await comparePhotos({
        roomKind: payload.roomKind,
        requestText: payload.note || "",
        originalImage: payload.beforeImage,
        generatedImage: targetComparisonImage
    });
    const materialBoardResult = buildSubmissionMaterialBoardResultFromComparison(comparison, payload.roomKind)
        || await analyzeMaterialBoard({
            roomKind: payload.roomKind,
            image: targetComparisonImage,
            note: payload.note || ""
        });
    const beforeRoomType = comparison.detectedRoomTypes?.before || "unknown";
    const afterRoomType = comparison.detectedRoomTypes?.after || "unknown";
    const transition = classifyRenovationTransition({
        roomKind: payload.roomKind,
        beforeRoomType,
        afterRoomType,
        changedElements: comparison.changedElements,
        comparisons: comparison.comparisons
    });
    const plumbingRelocation = buildPlumbingRelocationAssessment({
        roomKind: transition.roomKind,
        comparisons: comparison.comparisons,
        beforeStructured: comparison.structured?.before || null,
        afterStructured: comparison.structured?.after || null,
        transition,
        analysisMode,
        architectureDrift: comparison.architectureDrift || null
    });
    const initialSubmissionAnalysis = buildRenovationSubmissionAnalysis({
        roomKind: payload.roomKind,
        beforeRoomType,
        afterRoomType,
        changedElements: comparison.changedElements,
        comparisons: comparison.comparisons,
        transition,
        plumbingRelocation,
        beforeStructured: comparison.structured?.before || null,
        afterStructured: comparison.structured?.after || null,
        analysisMode
    });
    const scopedChangedElements = Array.isArray(initialSubmissionAnalysis.targetElements) && initialSubmissionAnalysis.targetElements.length > 0
        ? initialSubmissionAnalysis.targetElements
        : comparison.changedElements;
    const detectedMaterialBoardRoomKind = transition.roomKind;
    const workPrompt = beforeRoomType !== "unknown" && afterRoomType !== "unknown" && beforeRoomType !== afterRoomType
        ? buildRenovationPromptFromDetectedRoomTransition({
            beforeRoomType,
            afterRoomType,
            roomKind: detectedMaterialBoardRoomKind,
            comparisons: comparison.comparisons,
            changedElements: scopedChangedElements,
            transition,
            analysisMode
        })
        : buildRenovationPromptFromComparison({
            roomKind: detectedMaterialBoardRoomKind,
            comparisons: comparison.comparisons,
            changedElements: scopedChangedElements,
            transition,
            analysisMode
        });
    const scopePlan = buildRenovationScopePlan({
        roomKind: detectedMaterialBoardRoomKind,
        beforeRoomType,
        afterRoomType,
        changedElements: scopedChangedElements,
        comparisons: comparison.comparisons,
        transition
    });
    const finalizedSubmissionAnalysis = buildRenovationSubmissionAnalysis({
        roomKind: payload.roomKind,
        beforeRoomType,
        afterRoomType,
        changedElements: scopedChangedElements,
        comparisons: comparison.comparisons,
        transition,
        scopePlan,
        planningContext,
        plumbingRelocation,
        beforeStructured: comparison.structured?.before || null,
        afterStructured: comparison.structured?.after || null,
        analysisMode
    });
    const tradeBreakdown = buildRenovationTradeBreakdown(detectedMaterialBoardRoomKind, finalizedSubmissionAnalysis.targetElements, scopePlan);
    const estimateDecisionContext = buildEstimateDecisionContext({
        roomKind: detectedMaterialBoardRoomKind,
        changedElements: finalizedSubmissionAnalysis.targetElements,
        materialBoard: materialBoardResult.materialBoard,
        transition,
        measurementContext: planningContext,
        analysisSignals: {
            plumbingRelocation,
            plumbingScope: payload.plumbingScope || "auto",
            electricalScope: payload.electricalScope || "auto"
        },
        propertyContext: {
            region: payload.region || "Grand Montreal",
            city: payload.city || "",
            postalCode: payload.postalCode || "",
            borough: payload.borough || "",
            propertyType: payload.propertyType || "default",
            occupancyState: payload.occupancyState || "default",
            constructionPeriod: payload.constructionPeriod || "unknown",
            protectedSectorState: payload.protectedSectorState || "default",
            plumbingScope: payload.plumbingScope || "auto",
            electricalScope: payload.electricalScope || "auto"
        }
    });
    const summary = buildRenovationSubmissionSummary({
        roomKind: payload.roomKind,
        changedElements: finalizedSubmissionAnalysis.targetElements,
        comparisons: comparison.comparisons,
        beforeRoomType,
        afterRoomType,
        scopePlan,
        plumbingRelocation,
        analysisMode
    });

    let aiPricingEstimate = null;

    try {
        aiPricingEstimate = await generateAIPricingEstimate({
            estimateDecisionContext,
            changedElements: finalizedSubmissionAnalysis.targetElements,
            materialBoard: materialBoardResult.materialBoard,
            roomKind: detectedMaterialBoardRoomKind
        });
    } catch (aiPricingError) {
        console.warn("AI pricing estimate failed (non-blocking):", aiPricingError?.message || aiPricingError);
    }

    return {
        ...comparison,
        analysisMode,
        changedElements: finalizedSubmissionAnalysis.targetElements,
        plumbingRelocation,
        submissionAnalysis: finalizedSubmissionAnalysis,
        workPrompt,
        tradeBreakdown,
        scopePlan,
        estimateDecisionContext,
        aiPricingEstimate,
        summary,
        materialBoard: materialBoardResult.materialBoard,
        materialBoardAnalysis: materialBoardResult.analysis,
        materialBoardModelIdentifier: materialBoardResult.modelIdentifier,
        materialBoardProvider: materialBoardResult.provider || "replicate",
        materialBoardValidation: materialBoardResult.validation || null,
        comparisonValidation: comparison.validation || null,
        provider: comparison.provider || "replicate"
    };
}

module.exports = {
    generateImage,
    generateInteriorDesign,
    renderPlan3D,
    getAIConfigurationSummary,
    getCatalogSummary,
    getEstimateIntelligenceCatalogs,
    inpaintImage,
    analyzePhoto,
    estimatePhotoDepth,
    localizeTargetElement,
    segmentRoomElement,
    analyzeProductReference,
    analyzeMaterialBoard,
    comparePhotos,
    analyzeRenovationSubmission,
    fetchProductReferencePageMetadata,
    fetchExternalProductImageAsset,
    normalizeEditedImageToSource,
    __testables: {
        buildEditConditioningImages,
        buildInpaintInput,
        buildModelInput,
        normalizeEditedImageToSource,
        shouldRunInpaintReferenceRefinement,
        buildRenovationSubmissionAnalysis,
        buildSubmissionMaterialBoardResultFromComparison,
        buildPlumbingRelocationAssessment,
        buildRenovationScopePlan,
        areVisionFallbacksEnabled,
        getVisionProviderCandidates,
        getVisionProviderCandidatesForTask,
        getVisionRoutingSummary,
        classifyRenovationTransition,
        buildHtmlOnlyProductReferenceMetadata,
        buildKnownMerchantProductMetadataFallback,
        extractTilePackagePricingSignals,
        inferFallbackComparisonRoomType,
        deriveProductTitleFromUrl,
        inferProductReferenceFallbackAppearance,
        finalizeProductReference,
        buildInpaintReferenceRefinementPrompt,
        getSourceLockedInpaintDimensions,
        buildTargetLocalizationPrompt,
        getTargetLocalizationPromptAttempts,
        normalizeTargetLocalizationResult,
        supportsLiteralSurfaceGuide,
        validateBacksplashLocalization,
        validateFaucetLocalization,
        normalizeLocalizationBox,
        normalizeLocalizationAnchor,
        isPointInsideExpandedBox
    }
};