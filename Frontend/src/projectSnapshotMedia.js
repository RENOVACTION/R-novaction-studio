const IMPORT_MAX_IMAGE_DIMENSION = 2048;
const IMPORT_PNG_SIZE_THRESHOLD_BYTES = 2 * 1024 * 1024;

const SNAPSHOT_IMAGE_PROFILES = {
    reference: { maxDimension: 1920, mimeType: "image/jpeg", quality: 0.82 },
    after: { maxDimension: 1920, mimeType: "image/jpeg", quality: 0.82 },
    product: { maxDimension: 1600, mimeType: "image/jpeg", quality: 0.8 },
    inspiration: { maxDimension: 1920, mimeType: "image/jpeg", quality: 0.82 },
    mask: { maxDimension: 1920, mimeType: "image/png", quality: 1 }
};

function isImageDataUrl(value) {
    return typeof value === "string" && value.startsWith("data:image/");
}

function buildImageFingerprint(value) {
    const normalizedValue = String(value || "").trim();

    if (!normalizedValue) {
        return "";
    }

    return `${normalizedValue.length}:${normalizedValue.slice(0, 64)}:${normalizedValue.slice(-64)}`;
}

function stripImageDataUrl(imageLike) {
    if (!imageLike || typeof imageLike !== "object") {
        return imageLike;
    }

    const nextImage = { ...imageLike };
    delete nextImage.dataUrl;
    return nextImage;
}

function stripDuplicateRequestImage(imageLike, fingerprint, preserveDataUrl = false) {
    if (!imageLike || typeof imageLike !== "object") {
        return imageLike;
    }

    if (!imageLike.dataUrl || buildImageFingerprint(imageLike.dataUrl) !== fingerprint || preserveDataUrl) {
        return imageLike;
    }

    return stripImageDataUrl(imageLike);
}

function hasImageFallback(value) {
    return Boolean(String(value || "").trim());
}

function getImagePayloadDataUrl(imageLike) {
    if (typeof imageLike === "string") {
        return imageLike.startsWith("data:image/") ? imageLike : "";
    }

    if (!imageLike || typeof imageLike !== "object" || Array.isArray(imageLike)) {
        return "";
    }

    if (typeof imageLike.dataUrl === "string" && imageLike.dataUrl.startsWith("data:image/")) {
        return imageLike.dataUrl;
    }

    if (typeof imageLike.url === "string" && imageLike.url.startsWith("data:image/")) {
        return imageLike.url;
    }

    if (typeof imageLike.imageUrl === "string" && imageLike.imageUrl.startsWith("data:image/")) {
        return imageLike.imageUrl;
    }

    return "";
}

function getImagePayloadHttpUrl(imageLike) {
    if (typeof imageLike === "string") {
        return /^https?:\/\//i.test(imageLike.trim()) ? imageLike.trim() : "";
    }

    if (!imageLike || typeof imageLike !== "object" || Array.isArray(imageLike)) {
        return "";
    }

    if (typeof imageLike.url === "string" && /^https?:\/\//i.test(imageLike.url.trim())) {
        return imageLike.url.trim();
    }

    if (typeof imageLike.dataUrl === "string" && /^https?:\/\//i.test(imageLike.dataUrl.trim())) {
        return imageLike.dataUrl.trim();
    }

    if (typeof imageLike.imageUrl === "string" && /^https?:\/\//i.test(imageLike.imageUrl.trim())) {
        return imageLike.imageUrl.trim();
    }

    return "";
}

function getImagePayloadLargestDimension(imageLike) {
    if (!imageLike || typeof imageLike !== "object" || Array.isArray(imageLike)) {
        return 0;
    }

    const width = Number(imageLike.width || 0);
    const height = Number(imageLike.height || 0);

    return Math.max(width, height, 0);
}

function sanitizeRequestSummaryForSave(requestSummary, context, options = {}) {
    if (!requestSummary || typeof requestSummary !== "object") {
        return requestSummary;
    }

    const nextSummary = { ...requestSummary };
    const hasEntryImageFallback = hasImageFallback(options.entryImageUrl)
        || hasImageFallback(options.entryImage)
        || hasImageFallback(options.entryBaseImage);
    const shouldPreserveReferenceDataUrl = !(hasEntryImageFallback
        || hasImageFallback(nextSummary.imageUrl)
        || hasImageFallback(nextSummary.image)
        || hasImageFallback(nextSummary.baseImage));
    const hasComparisonImageFallback = Boolean(context.afterFingerprint || context.inspirationFingerprint);
    const shouldPreserveAfterDataUrl = !(hasEntryImageFallback
        || hasImageFallback(nextSummary.imageUrl)
        || hasImageFallback(nextSummary.image)
        || hasComparisonImageFallback);

    nextSummary.referenceImage = stripDuplicateRequestImage(
        nextSummary.referenceImage,
        context.referenceFingerprint,
        shouldPreserveReferenceDataUrl
    );
    const comparisonFingerprint = context.afterFingerprint || context.inspirationFingerprint;

    nextSummary.submissionAfterImage = stripDuplicateRequestImage(
        nextSummary.submissionAfterImage,
        comparisonFingerprint,
        shouldPreserveAfterDataUrl
    );

    if (buildImageFingerprint(nextSummary.comparisonOriginImage) === context.referenceFingerprint
        || buildImageFingerprint(nextSummary.comparisonOriginImage) === comparisonFingerprint) {
        delete nextSummary.comparisonOriginImage;
    }

    return nextSummary;
}

function sanitizeGenerationEntryForSave(entry, context) {
    if (!entry || typeof entry !== "object") {
        return entry;
    }

    const effectiveEntryImageUrl = entry.isReferenceImport && context.referencePhoto?.dataUrl
        ? context.referencePhoto.dataUrl
        : entry.imageUrl;

    const nextEntry = {
        ...entry,
        requestSummary: sanitizeRequestSummaryForSave(entry.requestSummary, context, {
            entryImageUrl: effectiveEntryImageUrl,
            entryImage: entry.image,
            entryBaseImage: entry.baseImage
        })
    };

    if (nextEntry.image && nextEntry.image === nextEntry.imageUrl) {
        delete nextEntry.image;
    }

    if (nextEntry.isReferenceImport && context.referencePhoto?.dataUrl) {
        nextEntry.imageUrl = context.referencePhoto.dataUrl;
        nextEntry.type = context.referencePhoto.type || nextEntry.type || "image/jpeg";
        nextEntry.width = context.referencePhoto.width || nextEntry.width || null;
        nextEntry.height = context.referencePhoto.height || nextEntry.height || null;
        nextEntry.orientationLabel = context.referencePhoto.orientationLabel || nextEntry.orientationLabel || "";

        if (nextEntry.image === nextEntry.imageUrl) {
            delete nextEntry.image;
        }
    }

    return nextEntry;
}

export function stripRedundantProjectSnapshotImages(projectSnapshot) {
    if (!projectSnapshot || typeof projectSnapshot !== "object") {
        return projectSnapshot;
    }

    const referenceFingerprint = buildImageFingerprint(projectSnapshot.referencePhoto?.dataUrl);
    const afterFingerprint = buildImageFingerprint(projectSnapshot.submissionAfterPhoto?.dataUrl);
    const inspirationFingerprint = buildImageFingerprint(
        projectSnapshot.precisionSession?.roomInspirationImage?.dataUrl || projectSnapshot.roomInspirationImage?.dataUrl
    );
    const context = {
        referenceFingerprint,
        afterFingerprint,
        inspirationFingerprint,
        referencePhoto: projectSnapshot.referencePhoto || null
    };

    return {
        ...projectSnapshot,
        generationResult: sanitizeGenerationEntryForSave(projectSnapshot.generationResult, context),
        editBaseImage: sanitizeGenerationEntryForSave(projectSnapshot.editBaseImage, context),
        comparisonImage: sanitizeGenerationEntryForSave(projectSnapshot.comparisonImage, context),
        generationHistory: Array.isArray(projectSnapshot.generationHistory)
            ? projectSnapshot.generationHistory.map((entry) => sanitizeGenerationEntryForSave(entry, context))
            : projectSnapshot.generationHistory,
        photoEditBaseImage: stripDuplicateRequestImage(projectSnapshot.photoEditBaseImage, referenceFingerprint, false)
    };
}

function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Lecture du fichier impossible."));
        reader.readAsDataURL(file);
    });
}

function loadImageElement(source) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("Chargement de l'image impossible."));
        image.src = source;
    });
}

function selectImportEncoding(file) {
    const fileType = String(file?.type || "").toLowerCase();

    if (fileType === "image/png" && Number(file?.size || 0) <= IMPORT_PNG_SIZE_THRESHOLD_BYTES) {
        return { mimeType: "image/png", quality: 1 };
    }

    if (fileType === "image/webp") {
        return { mimeType: "image/webp", quality: 0.84 };
    }

    return { mimeType: "image/jpeg", quality: 0.86 };
}

async function resizeImageDataUrl(source, options = {}) {
    if (!isImageDataUrl(source) || typeof document === "undefined") {
        return {
            dataUrl: source,
            width: null,
            height: null,
            orientationLabel: "",
            type: options.mimeType || ""
        };
    }

    const image = await loadImageElement(source);
    const width = image.naturalWidth || image.width || 0;
    const height = image.naturalHeight || image.height || 0;

    if (!width || !height) {
        return {
            dataUrl: source,
            width: null,
            height: null,
            orientationLabel: "",
            type: options.mimeType || ""
        };
    }

    const maxDimension = Math.max(1, Number(options.maxDimension || IMPORT_MAX_IMAGE_DIMENSION));
    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");

    if (!ctx) {
        return {
            dataUrl: source,
            width,
            height,
            orientationLabel: width >= height ? "paysage" : "portrait",
            type: options.mimeType || ""
        };
    }

    ctx.drawImage(image, 0, 0, targetWidth, targetHeight);

    const mimeType = options.mimeType || "image/jpeg";
    const quality = typeof options.quality === "number" ? options.quality : 0.82;
    const dataUrl = mimeType === "image/png"
        ? canvas.toDataURL(mimeType)
        : canvas.toDataURL(mimeType, quality);

    return {
        dataUrl,
        width: targetWidth,
        height: targetHeight,
        orientationLabel: targetWidth >= targetHeight ? "paysage" : "portrait",
        type: mimeType
    };
}

async function compressImageObjectForSnapshot(imageLike, profile) {
    if (!imageLike || typeof imageLike !== "object" || !isImageDataUrl(imageLike.dataUrl)) {
        return imageLike;
    }

    try {
        const compressed = await resizeImageDataUrl(imageLike.dataUrl, profile);

        return {
            ...imageLike,
            dataUrl: compressed.dataUrl,
            type: compressed.type || imageLike.type || profile.mimeType,
            width: compressed.width || imageLike.width || null,
            height: compressed.height || imageLike.height || null,
            orientationLabel: compressed.orientationLabel || imageLike.orientationLabel || ""
        };
    } catch {
        return imageLike;
    }
}

export async function optimizeImageTransportForRequest(imageLike, profile = {}) {
    if (imageLike === null || imageLike === undefined) {
        return imageLike;
    }

    const dataUrl = getImagePayloadDataUrl(imageLike);
    const httpUrl = getImagePayloadHttpUrl(imageLike);

    if (!dataUrl) {
        if (!imageLike || typeof imageLike !== "object" || Array.isArray(imageLike)) {
            return imageLike;
        }

        const nextImage = { ...imageLike };

        if (httpUrl) {
            nextImage.url = httpUrl;
        }

        if (typeof nextImage.imageUrl === "string" && httpUrl && nextImage.imageUrl === httpUrl) {
            delete nextImage.imageUrl;
        }

        if (typeof nextImage.image === "string" && httpUrl && nextImage.image === httpUrl) {
            delete nextImage.image;
        }

        return nextImage;
    }

    const maxDimension = Math.max(1, Number(profile.maxDimension || IMPORT_MAX_IMAGE_DIMENSION));
    const minBytesToOptimize = Math.max(0, Number(profile.minBytesToOptimize || 0));
    const shouldOptimize = getImagePayloadLargestDimension(imageLike) > maxDimension || dataUrl.length >= minBytesToOptimize;
    let optimizedData = {
        dataUrl,
        width: !imageLike || typeof imageLike !== "object" || Array.isArray(imageLike)
            ? null
            : Number(imageLike.width || 0) || null,
        height: !imageLike || typeof imageLike !== "object" || Array.isArray(imageLike)
            ? null
            : Number(imageLike.height || 0) || null,
        orientationLabel: !imageLike || typeof imageLike !== "object" || Array.isArray(imageLike)
            ? ""
            : imageLike.orientationLabel || "",
        type: typeof profile.mimeType === "string" && profile.mimeType.trim()
            ? profile.mimeType.trim()
            : !imageLike || typeof imageLike !== "object" || Array.isArray(imageLike)
                ? "image/jpeg"
                : imageLike.type || "image/jpeg"
    };

    if (shouldOptimize) {
        try {
            optimizedData = await resizeImageDataUrl(dataUrl, {
                maxDimension,
                mimeType: optimizedData.type,
                quality: typeof profile.quality === "number" ? profile.quality : 0.82
            });
        } catch {
            optimizedData = {
                ...optimizedData,
                dataUrl
            };
        }
    }

    if (typeof imageLike === "string") {
        return optimizedData.dataUrl || dataUrl;
    }

    if (!imageLike || typeof imageLike !== "object" || Array.isArray(imageLike)) {
        return imageLike;
    }

    const nextImage = {
        ...imageLike,
        dataUrl: optimizedData.dataUrl || dataUrl,
        type: optimizedData.type || imageLike.type || "image/jpeg",
        width: optimizedData.width || imageLike.width || null,
        height: optimizedData.height || imageLike.height || null,
        orientationLabel: optimizedData.orientationLabel || imageLike.orientationLabel || ""
    };

    if (httpUrl) {
        nextImage.url = httpUrl;
    } else {
        delete nextImage.url;
    }

    if (typeof nextImage.imageUrl === "string" && (nextImage.imageUrl === dataUrl || nextImage.imageUrl === nextImage.dataUrl || (httpUrl && nextImage.imageUrl === httpUrl))) {
        delete nextImage.imageUrl;
    }

    if (typeof nextImage.image === "string" && (nextImage.image === dataUrl || nextImage.image === nextImage.dataUrl || (httpUrl && nextImage.image === httpUrl))) {
        delete nextImage.image;
    }

    return nextImage;
}

export async function normalizeImageFile(file) {
    const dataUrl = await readFileAsDataUrl(file);

    if (typeof document === "undefined") {
        return {
            dataUrl,
            width: null,
            height: null,
            orientationLabel: "",
            type: String(file?.type || "image/jpeg")
        };
    }

    const encoding = selectImportEncoding(file);

    return resizeImageDataUrl(dataUrl, {
        maxDimension: IMPORT_MAX_IMAGE_DIMENSION,
        mimeType: encoding.mimeType,
        quality: encoding.quality
    });
}

export async function prepareProjectSnapshotForSave(projectSnapshot) {
    if (!projectSnapshot || typeof projectSnapshot !== "object") {
        return projectSnapshot;
    }

    const compressedReferencePhoto = await compressImageObjectForSnapshot(projectSnapshot.referencePhoto, SNAPSHOT_IMAGE_PROFILES.reference);
    const compressedAfterPhoto = await compressImageObjectForSnapshot(projectSnapshot.submissionAfterPhoto, SNAPSHOT_IMAGE_PROFILES.after);
    const compressedPhotoEditBase = await compressImageObjectForSnapshot(projectSnapshot.photoEditBaseImage, SNAPSHOT_IMAGE_PROFILES.reference);
    const compressedMask = await compressImageObjectForSnapshot(projectSnapshot.precisionSession?.inpaintMask || projectSnapshot.inpaintMask, SNAPSHOT_IMAGE_PROFILES.mask);
    const compressedProductReference = await compressImageObjectForSnapshot(projectSnapshot.precisionSession?.productReferenceImage || projectSnapshot.productReferenceImage, SNAPSHOT_IMAGE_PROFILES.product);
    const compressedRoomInspiration = await compressImageObjectForSnapshot(projectSnapshot.precisionSession?.roomInspirationImage || projectSnapshot.roomInspirationImage, SNAPSHOT_IMAGE_PROFILES.inspiration);

    return stripRedundantProjectSnapshotImages({
        ...projectSnapshot,
        referencePhoto: compressedReferencePhoto,
        submissionAfterPhoto: compressedAfterPhoto,
        photoEditBaseImage: compressedPhotoEditBase,
        precisionSession: projectSnapshot.precisionSession && typeof projectSnapshot.precisionSession === "object"
            ? {
                ...projectSnapshot.precisionSession,
                inpaintMask: compressedMask,
                productReferenceImage: compressedProductReference,
                roomInspirationImage: compressedRoomInspiration
            }
            : projectSnapshot.precisionSession,
        inpaintMask: compressedMask,
        productReferenceImage: compressedProductReference,
        roomInspirationImage: compressedRoomInspiration
    });
}

export function estimateSerializedPayloadBytes(value) {
    return new TextEncoder().encode(JSON.stringify(value)).length;
}