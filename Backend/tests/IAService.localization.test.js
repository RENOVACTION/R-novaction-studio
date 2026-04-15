const test = require("node:test");
const assert = require("node:assert/strict");

const { __testables } = require("../services/IAService");

const {
    buildTargetLocalizationPrompt,
    getTargetLocalizationPromptAttempts,
    normalizeTargetLocalizationResult
} = __testables;

test("adds backsplash-under-cabinets guidance for kitchen dosseret localization", () => {
    const prompt = buildTargetLocalizationPrompt({
        targetElement: "Dosseret",
        roomKind: "kitchen",
        note: "Remplacer le dosseret sous les armoires."
    });

    assert.match(prompt, /horizontal band directly above the countertop and directly below upper cabinets/i);
    assert.match(prompt, /outlets, switches, and short cabinet interruptions/i);
    assert.match(prompt, /much wider than tall/i);
    assert.match(prompt, /ignore adjacent blank painted wall, breakfast-nook wall, dining wall/i);
});

test("retries localization with a stronger backsplash-specific prompt only for kitchen surface bands", () => {
    const backsplashAttempts = getTargetLocalizationPromptAttempts({
        targetElement: "Dosseret",
        roomKind: "kitchen"
    });
    const faucetAttempts = getTargetLocalizationPromptAttempts({
        targetElement: "Robinetterie",
        roomKind: "kitchen"
    });

    assert.equal(backsplashAttempts.length, 2);
    assert.match(backsplashAttempts[1], /Retry mode:/i);
    assert.equal(faucetAttempts.length, 1);
});

test("adds lower-floor guidance for plancher localization", () => {
    const prompt = buildTargetLocalizationPrompt({
        targetElement: "Plancher",
        roomKind: "bathroom",
        note: "Remplacer les tuiles de sol visibles."
    });

    assert.match(prompt, /walkable floor plane in the lower foreground and mid-foreground/i);
    assert.match(prompt, /cabinet toe-kicks, vanity faces, bath mats, rugs/i);
    assert.match(prompt, /prefer found=true with the best approximate box/i);
});

test("retries localization with a stronger floor-specific prompt for plancher", () => {
    const floorAttempts = getTargetLocalizationPromptAttempts({
        targetElement: "Plancher",
        roomKind: "bathroom"
    });

    assert.equal(floorAttempts.length, 2);
    assert.match(floorAttempts[1], /dominant lower floor plane that recedes into the room/i);
});

test("accepts a wide lower-floor localization for plancher", () => {
    const payload = {
        targetElement: "Plancher",
        roomKind: "bathroom"
    };
    const rawValue = JSON.stringify({
        found: true,
        confidence: "high",
        reasoning: "Dominant visible tile floor in the lower half of the image.",
        boundingBox: {
            x: 0.12,
            y: 0.58,
            width: 0.74,
            height: 0.24
        },
        anchorPoint: {
            x: 0.49,
            y: 0.74
        }
    });

    const result = normalizeTargetLocalizationResult(rawValue, payload);

    assert.equal(result.found, true);
    assert.equal(result.confidence, "high");
    assert.ok(result.box);
    assert.ok(result.anchorPoint);
});

test("accepts a compact kitchen backsplash localization under the cabinets", () => {
    const payload = {
        targetElement: "Dosseret",
        roomKind: "kitchen"
    };
    const rawValue = JSON.stringify({
        found: true,
        confidence: "high",
        reasoning: "Compact backsplash band directly above the counter under the cabinet run.",
        boundingBox: {
            x: 0.19,
            y: 0.39,
            width: 0.18,
            height: 0.11
        },
        anchorPoint: {
            x: 0.28,
            y: 0.445
        }
    });

    const result = normalizeTargetLocalizationResult(rawValue, payload);

    assert.equal(result.found, true);
    assert.equal(result.confidence, "high");
    assert.ok(result.box);
    assert.ok(result.anchorPoint);
});

test("rejects a tall blank-wall false positive for kitchen backsplash localization", () => {
    const payload = {
        targetElement: "Dosseret",
        roomKind: "kitchen"
    };
    const rawValue = JSON.stringify({
        found: true,
        confidence: "medium",
        reasoning: "Large vertical wall region beside the kitchenette.",
        boundingBox: {
            x: 0.56,
            y: 0.18,
            width: 0.28,
            height: 0.56
        },
        anchorPoint: {
            x: 0.7,
            y: 0.44
        }
    });

    const result = normalizeTargetLocalizationResult(rawValue, payload);

    assert.equal(result.found, false);
    assert.match(result.notFoundReason, /zone de dosseret non fiable|comptoir et le dosseret/i);
});

test("rejects a tall upper-room false positive for plancher", () => {
    const payload = {
        targetElement: "Plancher",
        roomKind: "bathroom"
    };
    const rawValue = JSON.stringify({
        found: true,
        confidence: "medium",
        reasoning: "Large bright region spanning walls and floor.",
        boundingBox: {
            x: 0.18,
            y: 0.22,
            width: 0.46,
            height: 0.62
        },
        anchorPoint: {
            x: 0.4,
            y: 0.47
        }
    });

    const result = normalizeTargetLocalizationResult(rawValue, payload);

    assert.equal(result.found, false);
    assert.match(result.notFoundReason, /zone de plancher non fiable|photo montrant mieux le sol/i);
});

test("accepts a small sink-adjacent faucet localization", () => {
    const payload = {
        targetElement: "Robinetterie",
        roomKind: "kitchen"
    };
    const rawValue = JSON.stringify({
        found: true,
        confidence: "high",
        reasoning: "Small faucet attached to the visible sink.",
        boundingBox: {
            x: 0.54,
            y: 0.43,
            width: 0.055,
            height: 0.13
        },
        anchorPoint: {
            x: 0.568,
            y: 0.548
        },
        referenceSinkBox: {
            x: 0.49,
            y: 0.44,
            width: 0.15,
            height: 0.11
        }
    });

    const result = normalizeTargetLocalizationResult(rawValue, payload);

    assert.equal(result.found, true);
    assert.equal(result.confidence, "high");
    assert.ok(result.box);
    assert.ok(result.anchorPoint);
    assert.ok(result.sinkBox);
});

test("rejects a giant foreground faucet false positive", () => {
    const payload = {
        targetElement: "Robinetterie",
        roomKind: "kitchen"
    };
    const rawValue = JSON.stringify({
        found: true,
        confidence: "medium",
        reasoning: "Large faucet-like object in the foreground.",
        boundingBox: {
            x: 0.23,
            y: 0.38,
            width: 0.23,
            height: 0.48
        },
        anchorPoint: {
            x: 0.31,
            y: 0.86
        },
        referenceSinkBox: {
            x: 0.5,
            y: 0.43,
            width: 0.14,
            height: 0.1
        }
    });

    const result = normalizeTargetLocalizationResult(rawValue, payload);

    assert.equal(result.found, false);
    assert.match(result.notFoundReason, /robinetterie non fiable|évier visible/i);
});

test("rejects a faucet candidate that is not adjacent to the sink basin", () => {
    const payload = {
        targetElement: "Robinetterie",
        roomKind: "kitchen"
    };
    const rawValue = JSON.stringify({
        found: true,
        confidence: "high",
        reasoning: "Small faucet-shaped object away from the sink.",
        boundingBox: {
            x: 0.68,
            y: 0.36,
            width: 0.05,
            height: 0.12
        },
        anchorPoint: {
            x: 0.705,
            y: 0.47
        },
        referenceSinkBox: {
            x: 0.48,
            y: 0.43,
            width: 0.14,
            height: 0.1
        }
    });

    const result = normalizeTargetLocalizationResult(rawValue, payload);

    assert.equal(result.found, false);
    assert.match(result.notFoundReason, /robinetterie non fiable|évier visible/i);
});

test("rejects a faucet candidate whose anchor sits too high on the arch", () => {
    const payload = {
        targetElement: "Robinetterie",
        roomKind: "kitchen"
    };
    const rawValue = JSON.stringify({
        found: true,
        confidence: "high",
        reasoning: "Detected the faucet arch but not the true mounting base.",
        boundingBox: {
            x: 0.545,
            y: 0.415,
            width: 0.052,
            height: 0.125
        },
        anchorPoint: {
            x: 0.571,
            y: 0.448
        },
        referenceSinkBox: {
            x: 0.49,
            y: 0.44,
            width: 0.15,
            height: 0.11
        }
    });

    const result = normalizeTargetLocalizationResult(rawValue, payload);

    assert.equal(result.found, false);
    assert.match(result.notFoundReason, /robinetterie non fiable|évier visible/i);
});
