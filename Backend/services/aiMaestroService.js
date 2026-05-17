"use strict";

/*
 * aiMaestroService.js
 *
 * "Maestro" agent layer for image-edit requests. Two responsibilities:
 *
 *   1. planEditStrategy({ instruction, photoSource, qualityTier })
 *      Pre-flight LLM call that converts the raw user instruction into a
 *      structured edit specification (target, format, color, material,
 *      forbidden substitutions). Fast, text-only, ~1-2s.
 *
 *   2. judgeEditResult({ originalImage, generatedImage, spec })
 *      Post-flight Claude vision call that scores the generated image
 *      against the spec on three axes: target match, constraint respect,
 *      layout preservation. Returns score 0-100 + a list of failures and
 *      a corrective hint that can drive a retry. Reserved for Superior.
 *
 * Both functions silently return null when no API key is configured, so
 * the rest of the pipeline keeps running without Maestro. They are the
 * smallest possible orchestration layer — no chains, no loops here. The
 * caller decides whether to retry.
 */

const axios = require("axios");
const {
    getAnthropicVisionModelIdentifier
} = require("./aiConfigService");
const {
    parseJsonObjectFromText
} = require("./visionAnalysis");

const PLAN_TIMEOUT_MS = 6000;
const PLAN_HARD_BUDGET_MS = 7000;
const JUDGE_TIMEOUT_MS = 20000;
const JUDGE_HARD_BUDGET_MS = 22000;
const ANTHROPIC_ENDPOINT = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";

function withWallClockBudget(promise, budgetMs, label) {
    return Promise.race([
        promise,
        new Promise((resolve) => {
            setTimeout(() => {
                console.warn(`[aiMaestroService] ${label} exceeded wall-clock budget ${budgetMs}ms, returning null`);
                resolve(null);
            }, budgetMs);
        })
    ]);
}

function hasAnthropicCredentials() {
    return Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim());
}

function isMaestroEnabled() {
    if (process.env.AI_MAESTRO_ENABLED === "false") return false;
    return hasAnthropicCredentials();
}

function buildPlanPrompt(instruction, qualityTier, roomKind) {
    const tier = String(qualityTier || "standard").toLowerCase();
    const safeRoom = String(roomKind || "kitchen").toLowerCase();

    return `You are the orchestration agent for a photorealistic interior renovation image-edit pipeline.

The end user just typed this instruction (any language, often French):
"""
${String(instruction || "").trim()}
"""

Room kind: ${safeRoom}.
Quality tier requested: ${tier}.

Your job is to convert the instruction into a structured edit specification
that a downstream image model (Flux 2 Pro, Seedream, or Nano Banana Pro)
will follow precisely. Be exhaustive about constraints the model is known
to ignore: tile sizes, plank widths, finish materials, color shades.

Return ONLY a JSON object — no markdown, no commentary — with this schema:

{
  "intent": "edit" | "inpaint" | "full-room",
  "primaryTarget": string,            // e.g. "plancher", "dosseret", "armoires", "comptoir", "douche", "robinet"
  "secondaryTargets": string[],       // other elements the user may also be touching
  "preserveExplicit": string[],       // elements the user implicitly wants kept untouched
  "material": string,                 // e.g. "ceramic tile", "porcelain tile", "engineered hardwood", "quartz"
  "format": string,                   // e.g. "24x24", "12x24", "subway", "hexagon", or "" if not specified
  "color": string,                    // e.g. "gray", "warm white", "navy"
  "finish": string,                   // e.g. "matte", "polished", "honed"
  "pattern": string,                  // e.g. "running bond", "stacked", "herringbone", or ""
  "forbiddenSubstitutions": string[], // formats/materials the model must NOT use as a fallback
  "needsInpaintMask": boolean,        // true if the change is purely localized and would benefit from a mask
  "needsMaterialReference": boolean,  // true if the change references a precise tile/material the model is unlikely to invent correctly
  "recommendedModelProfile": "flux2" | "seedream" | "nano",
  "recommendedQualityTier": "standard" | "superior",
  "promptHints": string[],            // 2-5 specific English directives to add to the image-model prompt
  "ambiguityWarnings": string[]       // anything the user did not specify but the model will need to guess
}

Rules:
- If the user mentions a tile size like "24x24" or "12x24", set format AND list every other tile size as a forbiddenSubstitution.
- If the user mentions ceramic/porcelain/tuile, list "engineered wood", "vinyl plank", "wood-look tile", "laminate" as forbiddenSubstitutions.
- needsMaterialReference = true whenever format AND material are both specified for a tile/floor change — the model needs an example.
- needsInpaintMask = true for floor-only, backsplash-only, or single-cabinet color changes.
- recommendedQualityTier defaults to the user-requested tier; only escalate to "superior" if the change is high-risk (full room, multi-element, ambiguous).

Output ONLY the JSON.`;
}

async function planEditStrategy({ instruction, qualityTier = "standard", roomKind = "kitchen" } = {}) {
    if (!isMaestroEnabled()) return null;
    const trimmed = String(instruction || "").trim();
    if (!trimmed) return null;

    return withWallClockBudget(
        planEditStrategyImpl(trimmed, qualityTier, roomKind),
        PLAN_HARD_BUDGET_MS,
        "planEditStrategy"
    );
}

async function planEditStrategyImpl(trimmed, qualityTier, roomKind) {
    const modelIdentifier = getAnthropicVisionModelIdentifier();

    try {
        const response = await axios.post(ANTHROPIC_ENDPOINT, {
            model: modelIdentifier,
            max_tokens: 1200,
            temperature: 0.1,
            messages: [
                {
                    role: "user",
                    content: buildPlanPrompt(trimmed, qualityTier, roomKind)
                }
            ]
        }, {
            headers: {
                "x-api-key": process.env.ANTHROPIC_API_KEY,
                "anthropic-version": ANTHROPIC_VERSION,
                "Content-Type": "application/json"
            },
            timeout: PLAN_TIMEOUT_MS
        });

        const rawText = String(
            response.data?.content?.map((item) => item?.text || "").join("") || ""
        ).trim();
        const parsed = parseJsonObjectFromText(rawText);

        if (!parsed || typeof parsed !== "object") return null;

        return normalizePlanSpec(parsed);
    } catch (error) {
        console.warn(
            "[aiMaestroService] planEditStrategy failed (continuing without plan):",
            error?.response?.status || error?.code || error?.message?.slice(0, 200)
        );
        return null;
    }
}

function normalizePlanSpec(raw) {
    const ensureString = (value) => (typeof value === "string" ? value.trim() : "");
    const ensureArray = (value) => Array.isArray(value)
        ? value.map((item) => ensureString(item)).filter(Boolean)
        : [];
    const ensureBoolean = (value) => value === true;
    const intent = ["edit", "inpaint", "full-room"].includes(raw.intent) ? raw.intent : "edit";
    const recommendedModelProfile = ["flux2", "seedream", "nano"].includes(raw.recommendedModelProfile)
        ? raw.recommendedModelProfile
        : "";
    const recommendedQualityTier = ["standard", "superior"].includes(raw.recommendedQualityTier)
        ? raw.recommendedQualityTier
        : "";

    return {
        intent,
        primaryTarget: ensureString(raw.primaryTarget),
        secondaryTargets: ensureArray(raw.secondaryTargets),
        preserveExplicit: ensureArray(raw.preserveExplicit),
        material: ensureString(raw.material),
        format: ensureString(raw.format),
        color: ensureString(raw.color),
        finish: ensureString(raw.finish),
        pattern: ensureString(raw.pattern),
        forbiddenSubstitutions: ensureArray(raw.forbiddenSubstitutions),
        needsInpaintMask: ensureBoolean(raw.needsInpaintMask),
        needsMaterialReference: ensureBoolean(raw.needsMaterialReference),
        recommendedModelProfile,
        recommendedQualityTier,
        promptHints: ensureArray(raw.promptHints),
        ambiguityWarnings: ensureArray(raw.ambiguityWarnings)
    };
}

/**
 * Build a compact directive block to append to the image-model prompt
 * once a plan has been produced. Keep it short — long prompts dilute
 * intent on Flux 2 / Seedream.
 */
function buildPromptAugmentationFromPlan(plan) {
    if (!plan) return "";

    const lines = [];

    if (plan.material || plan.format || plan.color) {
        const parts = [
            plan.format ? `${plan.format} format` : "",
            plan.color ? `${plan.color} color` : "",
            plan.material ? plan.material : "",
            plan.finish ? `${plan.finish} finish` : "",
            plan.pattern ? `${plan.pattern} layout` : ""
        ].filter(Boolean);
        if (parts.length > 0) {
            lines.push(`MAESTRO SPEC: render the targeted surface as ${parts.join(", ")}.`);
        }
    }

    if (plan.forbiddenSubstitutions.length > 0) {
        lines.push(
            `MAESTRO FORBIDS substituting with: ${plan.forbiddenSubstitutions.slice(0, 8).join(", ")}.`
        );
    }

    if (plan.preserveExplicit.length > 0) {
        lines.push(
            `MAESTRO PRESERVES (do not modify): ${plan.preserveExplicit.slice(0, 8).join(", ")}.`
        );
    }

    if (plan.promptHints.length > 0) {
        lines.push(...plan.promptHints.slice(0, 5));
    }

    return lines.join(" ");
}

function buildJudgePrompt(plan, instruction, roomKind) {
    return `You are the quality judge for an interior renovation image-edit pipeline.

You will see two images:
  - IMAGE 1: original photo (the source the user wanted to edit)
  - IMAGE 2: the generated photo (the model's output)

Original user instruction (any language, often French):
"""
${String(instruction || "").trim()}
"""

Room: ${roomKind || "kitchen"}.

Edit specification produced by the planner:
${JSON.stringify(plan || {}, null, 2)}

Score the generated image on a 0-100 scale across these axes:

  - targetMatch         (0-100): does IMAGE 2 actually apply the requested change to the right element?
  - constraintRespect   (0-100): are tile format, material, color, finish, pattern faithful to the spec?
  - layoutPreserved     (0-100): are camera angle, walls, ceiling, doors, windows, fixture positions intact between IMAGE 1 and IMAGE 2?
  - finishQuality       (0-100): is the result photorealistic, free of distortions, and buildable?

Compute overallScore as the minimum of the four axes (one bad axis ruins the result).

Also identify:
  - failures: array of strings describing concrete problems the user would notice
  - correctiveHint: a single English sentence telling the image model exactly what to fix on a retry

Return ONLY a JSON object — no markdown — with this exact schema:
{
  "targetMatch": number,
  "constraintRespect": number,
  "layoutPreserved": number,
  "finishQuality": number,
  "overallScore": number,
  "verdict": "accept" | "retry" | "reject",
  "failures": string[],
  "correctiveHint": string
}

Verdict rules:
  - "accept" when overallScore >= 75 and no failure mentions wrong material/format/missing target.
  - "retry"  when overallScore is between 50 and 74, OR when a single fixable issue (wrong tile size, wrong color shade, partial coverage) is present.
  - "reject" when overallScore < 50 or layoutPreserved < 60 (room was rebuilt instead of edited).

Output ONLY the JSON.`;
}

async function fetchImageBase64ForClaude(source) {
    if (!source || typeof source !== "string") return null;
    const trimmed = source.trim();
    if (!trimmed) return null;

    if (trimmed.startsWith("data:")) {
        const match = trimmed.match(/^data:([^;]+);base64,(.+)$/);
        if (!match) return null;
        return { mediaType: match[1], data: match[2] };
    }

    try {
        const response = await axios.get(trimmed, {
            responseType: "arraybuffer",
            timeout: 20000
        });
        const mediaType = String(response.headers?.["content-type"] || "image/png").split(";")[0].trim();
        const data = Buffer.from(response.data).toString("base64");
        return { mediaType, data };
    } catch (error) {
        console.warn(
            "[aiMaestroService] failed to fetch image for judge:",
            error?.code || error?.message?.slice(0, 200)
        );
        return null;
    }
}

async function judgeEditResult({
    originalImage,
    generatedImage,
    instruction,
    plan = null,
    roomKind = "kitchen"
} = {}) {
    if (!isMaestroEnabled()) return null;
    if (!originalImage || !generatedImage) return null;

    return withWallClockBudget(
        judgeEditResultImpl({ originalImage, generatedImage, instruction, plan, roomKind }),
        JUDGE_HARD_BUDGET_MS,
        "judgeEditResult"
    );
}

async function judgeEditResultImpl({ originalImage, generatedImage, instruction, plan, roomKind }) {
    const modelIdentifier = getAnthropicVisionModelIdentifier();

    try {
        const [beforeImage, afterImage] = await Promise.all([
            fetchImageBase64ForClaude(originalImage),
            fetchImageBase64ForClaude(generatedImage)
        ]);

        if (!beforeImage || !afterImage) return null;

        const response = await axios.post(ANTHROPIC_ENDPOINT, {
            model: modelIdentifier,
            max_tokens: 1500,
            temperature: 0.1,
            messages: [
                {
                    role: "user",
                    content: [
                        {
                            type: "image",
                            source: { type: "base64", media_type: beforeImage.mediaType, data: beforeImage.data }
                        },
                        {
                            type: "image",
                            source: { type: "base64", media_type: afterImage.mediaType, data: afterImage.data }
                        },
                        {
                            type: "text",
                            text: buildJudgePrompt(plan, instruction, roomKind)
                        }
                    ]
                }
            ]
        }, {
            headers: {
                "x-api-key": process.env.ANTHROPIC_API_KEY,
                "anthropic-version": ANTHROPIC_VERSION,
                "Content-Type": "application/json"
            },
            timeout: JUDGE_TIMEOUT_MS
        });

        const rawText = String(
            response.data?.content?.map((item) => item?.text || "").join("") || ""
        ).trim();
        const parsed = parseJsonObjectFromText(rawText);

        if (!parsed || typeof parsed !== "object") return null;

        return normalizeJudgeResult(parsed);
    } catch (error) {
        console.warn(
            "[aiMaestroService] judgeEditResult failed (accepting as-is):",
            error?.response?.status || error?.code || error?.message?.slice(0, 200)
        );
        return null;
    }
}

function clampScore(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(100, Math.round(n)));
}

function normalizeJudgeResult(raw) {
    const verdict = ["accept", "retry", "reject"].includes(raw.verdict) ? raw.verdict : "accept";
    return {
        targetMatch: clampScore(raw.targetMatch),
        constraintRespect: clampScore(raw.constraintRespect),
        layoutPreserved: clampScore(raw.layoutPreserved),
        finishQuality: clampScore(raw.finishQuality),
        overallScore: clampScore(raw.overallScore),
        verdict,
        failures: Array.isArray(raw.failures) ? raw.failures.filter((s) => typeof s === "string" && s.trim()) : [],
        correctiveHint: typeof raw.correctiveHint === "string" ? raw.correctiveHint.trim() : ""
    };
}

module.exports = {
    planEditStrategy,
    judgeEditResult,
    buildPromptAugmentationFromPlan,
    isMaestroEnabled,
    __testables: {
        normalizePlanSpec,
        normalizeJudgeResult,
        buildPlanPrompt,
        buildJudgePrompt,
        buildPromptAugmentationFromPlan
    }
};
