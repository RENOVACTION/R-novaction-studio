const test = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");

const { __testables } = require("../services/IAService");

const {
    buildEditConditioningImages,
    buildInpaintInput,
    buildInpaintReferenceRefinementPrompt,
    buildModelInput,
    getSourceLockedInpaintDimensions,
    normalizeEditedImageToSource,
    shouldRunInpaintReferenceRefinement,
    supportsLiteralSurfaceGuide
} = __testables;

test("keeps the source image first and the model image second for Nano room transfers", () => {
    const images = buildEditConditioningImages(
        "data:image/png;base64,source-room",
        "data:image/png;base64,model-room"
    );

    assert.deepEqual(images, [
        "data:image/png;base64,source-room",
        "data:image/png;base64,model-room"
    ]);
});

test("keeps a source-lock image between the intermediate base and the model image", () => {
    const images = buildEditConditioningImages(
        "https://example.com/intermediate.png",
        "data:image/png;base64,model-room",
        "data:image/png;base64,source-room-lock"
    );

    assert.deepEqual(images, [
        "https://example.com/intermediate.png",
        "data:image/png;base64,source-room-lock",
        "data:image/png;base64,model-room"
    ]);
});

test("collapses identical base and reference images to a single conditioning input", () => {
    const images = buildEditConditioningImages(
        "data:image/png;base64,source-room",
        "data:image/png;base64,source-room"
    );

    assert.deepEqual(images, ["data:image/png;base64,source-room"]);
});

test("builds a Seedream edit payload with supported size values and all conditioning images", () => {
    const conditioningImages = buildEditConditioningImages(
        "https://example.com/intermediate.png",
        "data:image/png;base64,model-room",
        "data:image/png;base64,source-room-lock"
    );

    const input = buildModelInput(
        "bytedance/seedream-4.5",
        "Add a white herringbone backsplash and keep everything else identical.",
        "3840x2160",
        conditioningImages
    );

    assert.equal(input.size, "2K");
    assert.equal(input.aspect_ratio, "match_input_image");
    assert.equal(input.max_images, 1);
    assert.equal(input.sequential_image_generation, "disabled");
    assert.deepEqual(input.image_input, conditioningImages);
});

test("builds a Seedream generation payload with a standard aspect ratio when no reference image is present", () => {
    const input = buildModelInput(
        "bytedance/seedream-4.5",
        "Generate a calm modern kitchen.",
        "1024x1792",
        null
    );

    assert.equal(input.size, "2K");
    assert.equal(input.aspect_ratio, "9:16");
    assert.equal(input.max_images, 1);
    assert.equal(input.sequential_image_generation, "disabled");
    assert.equal("image_input" in input, false);
});

test("locks inpaint dimensions to the imported source photo when available", () => {
    assert.deepEqual(getSourceLockedInpaintDimensions({
        image: {
            width: 627,
            height: 859
        },
        imageSize: "3840x2160"
    }), {
        width: 627,
        height: 859,
        lockedToSource: true
    });
});

test("builds an inpaint payload using source-locked portrait dimensions instead of the UI format", () => {
    const result = buildInpaintInput("stability-ai/sdxl", {
        prompt: "Change only the floor tile to modern white tile.",
        imageSize: "3840x2160",
        image: {
            source: "data:image/png;base64,source-room",
            width: 627,
            height: 859
        },
        mask: {
            source: "data:image/png;base64,mask-room"
        },
        negativePrompt: "blurry",
        promptStrength: 0.8
    });

    assert.equal(result.input.width, 640);
    assert.equal(result.input.height, 832);
    assert.equal(result.input.prompt_strength, 0.8);
});

test("normalizes an edited image back to the imported photo dimensions and format", async () => {
    const sourceBuffer = await sharp({
        create: {
            width: 640,
            height: 360,
            channels: 3,
            background: { r: 10, g: 20, b: 30 }
        }
    }).jpeg({ quality: 90 }).toBuffer();
    const generatedBuffer = await sharp({
        create: {
            width: 512,
            height: 512,
            channels: 3,
            background: { r: 200, g: 180, b: 160 }
        }
    }).png().toBuffer();
    const sourceDataUrl = `data:image/jpeg;base64,${sourceBuffer.toString("base64")}`;
    const generatedDataUrl = `data:image/png;base64,${generatedBuffer.toString("base64")}`;

    const normalized = await normalizeEditedImageToSource(generatedDataUrl, sourceDataUrl);

    assert.equal(normalized.normalized, true);
    assert.equal(normalized.width, 640);
    assert.equal(normalized.height, 360);
    assert.equal(normalized.type, "image/jpeg");
    assert.match(normalized.imageUrl, /^data:image\/jpeg;base64,/);

    const outputBuffer = Buffer.from(normalized.imageUrl.split(",")[1], "base64");
    const outputMetadata = await sharp(outputBuffer).metadata();

    assert.equal(outputMetadata.width, 640);
    assert.equal(outputMetadata.height, 360);
    assert.equal(outputMetadata.format, "jpeg");
});

test("normalizes an edited image back to the source dimensions even without a data-url mime type", async () => {
    const sourceBuffer = await sharp({
        create: {
            width: 900,
            height: 600,
            channels: 3,
            background: { r: 15, g: 25, b: 35 }
        }
    }).jpeg({ quality: 90 }).toBuffer();
    const generatedBuffer = await sharp({
        create: {
            width: 1024,
            height: 1024,
            channels: 3,
            background: { r: 210, g: 190, b: 170 }
        }
    }).png().toBuffer();
    const generatedDataUrl = `data:image/png;base64,${generatedBuffer.toString("base64")}`;

    const normalized = await normalizeEditedImageToSource(generatedDataUrl, sourceBuffer);

    assert.equal(normalized.normalized, true);
    assert.equal(normalized.width, 900);
    assert.equal(normalized.height, 600);
    assert.equal(normalized.type, "image/jpeg");

    const outputBuffer = Buffer.from(normalized.imageUrl.split(",")[1], "base64");
    const outputMetadata = await sharp(outputBuffer).metadata();

    assert.equal(outputMetadata.width, 900);
    assert.equal(outputMetadata.height, 600);
    assert.equal(outputMetadata.format, "jpeg");
});

test("preserves the generated aspect ratio instead of stretching it to the source footprint", async () => {
    const sourceBuffer = await sharp({
        create: {
            width: 640,
            height: 360,
            channels: 3,
            background: { r: 10, g: 20, b: 30 }
        }
    }).png().toBuffer();
    const generatedBuffer = await sharp({
        create: {
            width: 512,
            height: 512,
            channels: 3,
            background: { r: 200, g: 180, b: 160 }
        }
    }).png().toBuffer();
    const sourceDataUrl = `data:image/png;base64,${sourceBuffer.toString("base64")}`;
    const generatedDataUrl = `data:image/png;base64,${generatedBuffer.toString("base64")}`;

    const normalized = await normalizeEditedImageToSource(generatedDataUrl, sourceDataUrl);

    assert.equal(normalized.normalized, true);
    assert.equal(normalized.width, 640);
    assert.equal(normalized.height, 360);
    assert.equal(normalized.type, "image/png");

    const outputBuffer = Buffer.from(normalized.imageUrl.split(",")[1], "base64");
    const { data, info } = await sharp(outputBuffer)
        .raw()
        .toBuffer({ resolveWithObject: true });
    const getPixel = (x, y) => {
        const offset = (y * info.width + x) * info.channels;

        return Array.from(data.slice(offset, offset + info.channels));
    };
    const leftPixel = getPixel(24, Math.floor(info.height / 2));
    const centerPixel = getPixel(Math.floor(info.width / 2), Math.floor(info.height / 2));
    const rightPixel = getPixel(info.width - 25, Math.floor(info.height / 2));

    assert.deepEqual(leftPixel.slice(0, 3), [10, 20, 30]);
    assert.deepEqual(rightPixel.slice(0, 3), [10, 20, 30]);
    assert.deepEqual(centerPixel.slice(0, 3), [200, 180, 160]);
});

test("accepts image transport objects when normalizing an edited image back to the source footprint", async () => {
    const sourceBuffer = await sharp({
        create: {
            width: 1440,
            height: 1920,
            channels: 3,
            background: { r: 25, g: 35, b: 45 }
        }
    }).jpeg({ quality: 90 }).toBuffer();
    const generatedBuffer = await sharp({
        create: {
            width: 704,
            height: 1472,
            channels: 3,
            background: { r: 220, g: 210, b: 200 }
        }
    }).png().toBuffer();
    const sourceDataUrl = `data:image/jpeg;base64,${sourceBuffer.toString("base64")}`;
    const generatedDataUrl = `data:image/png;base64,${generatedBuffer.toString("base64")}`;

    const normalized = await normalizeEditedImageToSource(
        { url: generatedDataUrl },
        { dataUrl: sourceDataUrl }
    );

    assert.equal(normalized.normalized, true);
    assert.equal(normalized.width, 1440);
    assert.equal(normalized.height, 1920);
    assert.equal(normalized.type, "image/jpeg");
    assert.equal(normalized.reason, "");
});

test("forces reference refinement when optimizeForSpeed is enabled but the first inpaint pass ignored the reference image", () => {
    assert.equal(shouldRunInpaintReferenceRefinement({
        optimizeForSpeed: true,
        referenceImage: { source: "data:image/png;base64,product-ref" }
    }, false), true);
});

test("skips forced reference refinement when the first inpaint pass already consumed the reference image", () => {
    assert.equal(shouldRunInpaintReferenceRefinement({
        optimizeForSpeed: true,
        referenceImage: { source: "data:image/png;base64,product-ref" }
    }, true), false);
});

test("does not refine without a reference image", () => {
    assert.equal(shouldRunInpaintReferenceRefinement({
        optimizeForSpeed: true,
        referenceImage: null
    }, false), false);
});

test("skips the literal surface guide for floor targets so the floor plane is not flattened", () => {
    assert.equal(supportsLiteralSurfaceGuide({ targetElement: "Plancher" }), false);
    assert.equal(supportsLiteralSurfaceGuide({ targetElement: "Tuiles de sol" }), false);
    assert.equal(supportsLiteralSurfaceGuide({ targetElement: "Dosseret" }), true);
});

test("adds floor-specific scale and perspective guardrails to reference refinement prompts", () => {
    const prompt = buildInpaintReferenceRefinementPrompt({
        targetElement: "Plancher"
    });

    assert.match(prompt, /floor-plane perspective, vanishing direction, module size, and grout spacing/i);
    assert.match(prompt, /different tile size, different plank width, diagonal layout, herringbone, chevron, mosaic, or oversized slab/i);
});