const { normalizeEstimateRoomKind, formatEstimateRoomKind } = require("../utils/estimateRoomKind");

function formatFeet(value) {
    return `${Number(value).toFixed(1).replace(/\.0$/, "")} ft`;
}

const ROOM_PROMPT_FOCUS = {
    kitchen: "Focus on cabinetry, countertops, backsplash, appliance integration, circulation, task lighting, and high-end kitchen detailing.",
    bathroom: "Focus on the vanity, shower or bath configuration, tilework, plumbing fixtures, lighting layers, storage, and realistic spa-oriented usability.",
    "powder-room": "Focus on the compact vanity, mirror, toilet, and a polished, hotel-like finish in a small footprint.",
    laundry: "Focus on washer and dryer integration, storage, utility surfaces, floor durability, and a clean functional layout.",
    mudroom: "Focus on rugged flooring, coat and shoe storage, seating, and a practical yet welcoming entry zone.",
    kitchenette: "Focus on compact cabinetry, countertop efficiency, sink integration, backsplash durability, and circulation in a tight footprint.",
    bedroom: "Focus on wall finishes, flooring warmth, lighting ambiance, closet organization, and comfort-driven detailing.",
    "living-room": "Focus on flooring, wall treatment, lighting hierarchy, fireplace integration, built-in storage, and the main visual volume of the room."
};

function getRoomPromptDefinition(roomKind) {
    const key = normalizeEstimateRoomKind(roomKind, "kitchen");
    return {
        label: key,
        title: formatEstimateRoomKind(key, "en"),
        focus: ROOM_PROMPT_FOCUS[key] || ROOM_PROMPT_FOCUS.kitchen
    };
}

function normalizeForMatching(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function normalizeConceptDirection(value) {
    const normalizedValue = String(value || "").trim().toLowerCase();

    if (["budget-friendly", "balanced", "premium"].includes(normalizedValue)) {
        return normalizedValue;
    }

    return "";
}

function buildConceptDirectionGuidance(conceptDirection) {
    const normalizedConceptDirection = normalizeConceptDirection(conceptDirection);

    if (normalizedConceptDirection === "budget-friendly") {
        return "Concept direction: budget-friendly. Keep the room attractive and realistic, but bias toward cost-aware choices, standard formats, restrained detailing, simpler fabrication, and value-engineered materials that still align with the dominant finish brief. Avoid bespoke millwork, heavy luxury cues, or expensive visual complexity.";
    }

    if (normalizedConceptDirection === "premium") {
        return "Concept direction: premium. Keep the same room shell but push the design toward a more elevated renovation with richer material depth, more tailored millwork cues, stronger detailing, larger-format surfaces where appropriate, layered lighting, and a more bespoke high-end feel. Avoid builder-grade shortcuts or cheap-looking substitutions.";
    }

    if (normalizedConceptDirection === "balanced") {
        return "Concept direction: balanced. Keep the room realistic and design-forward with a mid-range renovation posture: durable upgrades, clean detailing, a few focal moments, and an even trade-off between cost, performance, and visual impact. Avoid looking either entry-level or ultra-luxury.";
    }

    return "";
}

function bathroomPaletteHidesTileColors(designOptions) {
    const paletteValue = designOptions?.Palettes;

    return typeof paletteValue === "string"
        && paletteValue.trim()
        && normalizeForMatching(paletteValue) !== normalizeForMatching("Aucune palette");
}

function buildCriticalOptionRules(designOptions, roomKind) {
    const rules = [];

    Object.entries(designOptions || {}).forEach(([categoryName, value]) => {
        const normalizedCategoryName = normalizeForMatching(categoryName);
        const normalizedValue = normalizeForMatching(value);

        if (roomKind === "kitchen" && normalizedCategoryName.includes("evier")) {
            if (normalizedValue.includes("double")) {
                rules.push("A double-basin kitchen sink is mandatory. Reject any single-basin sink, bar sink, compact sink, or visually ambiguous sink configuration.");
            }

            if (normalizedValue.includes("simple")) {
                rules.push("A single-basin kitchen sink is mandatory. Reject any double-basin or divided sink.");
            }
        }

        if (roomKind === "kitchen" && (normalizedCategoryName.includes("cuisini") || normalizedCategoryName.includes("plaque"))) {
            if (normalizedValue.includes("électrique") || normalizedValue.includes("electrique")) {
                rules.push("The cooktop or range must be electric only. Reject gas burners, gas grates, gas flames, mixed fuel appliances, and induction-only styling if it conflicts with a standard electric range appearance.");
            }

            if (normalizedValue.includes("gaz")) {
                rules.push("The cooktop or range must be gas only. Visible gas burners and grates are required.");
            }

            if (normalizedValue.includes("induction")) {
                rules.push("The cooktop must be induction only. Reject visible coil burners or gas burners.");
            }
        }

        if (roomKind === "bathroom" && normalizedCategoryName.includes("douches") && normalizedValue.includes("aucune")) {
            rules.push("Do not include any shower in this bathroom.");
        }

        if (roomKind === "bathroom" && normalizedCategoryName.includes("bains") && normalizedValue.includes("aucun")) {
            rules.push("Do not include any bathtub in this bathroom.");
        }

        if (roomKind === "bathroom" && normalizedCategoryName.includes("niche")) {
            if (normalizedValue.includes("aucune")) {
                rules.push("Do not include any wall niche in the bathroom.");
            }

            if (normalizedValue.includes("1 niche horizontale")) {
                rules.push("Include exactly one and only one shower wall niche, and it must be horizontal. Reject any second niche, any vertical niche, any double niche layout, and any additional decorative niche.");
            }

            if (normalizedValue.includes("1 niche verticale")) {
                rules.push("Include exactly one and only one shower wall niche, and it must be vertical. Reject any second niche, any horizontal niche, any double niche layout, and any additional decorative niche.");
            }

            if (normalizedValue.includes("2 niches horizontales")) {
                rules.push("Include exactly two and only two shower wall niches, and both niches must be horizontal. Reject any single niche layout, any vertical niche, and any layout with more than two niches.");
            }

            if (normalizedValue.includes("2 niches verticales")) {
                rules.push("Include exactly two and only two shower wall niches, and both niches must be vertical. Reject any single niche layout, any horizontal niche, and any layout with more than two niches.");
            }

            if (normalizedValue.includes("simple")) {
                rules.push("Include exactly one and only one shower wall niche. Reject any second niche, any double niche layout, and any additional decorative niche.");
            }

            if (normalizedValue.includes("double")) {
                rules.push("Include exactly two and only two coordinated wall niches. Reject any single niche layout and reject any layout with more than two niches.");
            }

            if (normalizedValue.includes("horizontale")) {
                rules.push("Use a clearly horizontal wall niche design. Reject vertical niche compositions.");
            }

            if (normalizedValue.includes("verticale")) {
                rules.push("Use a clearly vertical wall niche design. Reject horizontal niche compositions.");
            }
        }

        if (roomKind === "bathroom" && normalizedCategoryName.includes("installation vanite")) {
            if (normalizedValue.includes("flottante")) {
                rules.push("The vanity must be wall-mounted and floating. Reject any floor-standing vanity, toe-kick base, or legs touching the floor.");
            }

            if (normalizedValue.includes("au sol")) {
                rules.push("The vanity must be floor-standing. Reject any floating or wall-mounted vanity.");
            }
        }

        if (roomKind === "bathroom" && normalizedCategoryName.includes("configuration lavabo")) {
            if (normalizedValue.includes("simple")) {
                rules.push("The vanity must include exactly one sink only. Reject any double-sink vanity or two-basin configuration.");
            }

            if (normalizedValue.includes("double")) {
                rules.push("The vanity must include exactly two sinks. Reject any single-sink vanity or one-basin configuration.");
            }
        }

        if (roomKind === "bathroom" && normalizedCategoryName.includes("tuile") && normalizedCategoryName.includes("mur")) {
            rules.push(`Use the exact selected wall tile specification for ${categoryName}.`);
        }

        if (roomKind === "bathroom" && normalizedCategoryName.includes("tuile") && normalizedCategoryName.includes("sol")) {
            rules.push(`Use the exact selected floor tile specification for ${categoryName}.`);
        }

        if (roomKind === "bathroom" && normalizedCategoryName.includes("couleur") && normalizedCategoryName.includes("tuile")) {
            rules.push(`Respect the exact chosen tile color for ${categoryName}.`);
        }

        if (normalizedCategoryName.includes("eclairage") && Array.isArray(value) && value.length > 0) {
            rules.push(`All selected lighting choices for ${categoryName} must be visibly present and readable in the render: ${value.join(", ")}. Do not omit, replace, simplify, or reinterpret any of them.`);
        }

        if (normalizedCategoryName.includes("eclairage") && typeof value === "string" && value.trim()) {
            rules.push(`The lighting choice for ${categoryName} must be exactly ${value} and must be clearly visible in the render.`);
        }

        if (roomKind === "bathroom" && normalizedCategoryName.includes("robinetterie de douche") && Array.isArray(value) && value.length > 0) {
            rules.push(`Include all selected shower fixture types: ${value.join(", ")}.`);
        }
    });

    return rules.join(" ");
}

function formatPoint(item, pixelsPerFoot, xKey, yKey) {
    if (!pixelsPerFoot) {
        return `(${item[xKey]}, ${item[yKey]}) px`;
    }

    return `(${(item[xKey] / pixelsPerFoot).toFixed(1)} ft, ${(item[yKey] / pixelsPerFoot).toFixed(1)} ft)`;
}

function describeSegments(items, label, pixelsPerFoot) {
    if (!Array.isArray(items) || items.length === 0) {
        return `0 ${label}`;
    }

    const samples = items
        .slice(0, 8)
        .map((item, index) => `${label} ${index + 1}: ${item.lengthFeet ? formatFeet(item.lengthFeet) : "unspecified length"}, from ${formatPoint(item, pixelsPerFoot, "x1", "y1")} to ${formatPoint(item, pixelsPerFoot, "x2", "y2")}`)
        .join(", ");

    return `${items.length} ${label}${items.length > 1 ? "s" : ""}${samples ? ` [${samples}]` : ""}`;
}

function flattenSection(sectionName, value) {
    if (typeof value === "string") {
        return `${sectionName}: ${value}`;
    }

    if (Array.isArray(value)) {
        return value.length > 0 ? `${sectionName}: ${value.join(", ")}` : "";
    }

    if (!value || typeof value !== "object") {
        return "";
    }

    return Object.entries(value)
        .map(([key, itemValue]) => `${sectionName} ${key}: ${itemValue}`)
        .join(", ");
}

function getDominantBriefFieldLabels(roomKind) {
    if (roomKind === "bathroom") {
        return {
            palette: "palette",
            vanity: "vanity look",
            countertop: "countertop look",
            wallTile: "wall tile look",
            floorTile: "floor tile look",
            metalFinish: "metal finish"
        };
    }

    if (roomKind === "powder-room") {
        return {
            palette: "palette",
            vanity: "vanity look",
            floor: "floor look",
            metalFinish: "metal finish"
        };
    }

    if (roomKind === "bedroom") {
        return {
            palette: "palette",
            floor: "floor look",
            wall: "wall treatment",
            closet: "closet look",
            lighting: "lighting atmosphere"
        };
    }

    if (roomKind === "living-room") {
        return {
            palette: "palette",
            floor: "floor look",
            wall: "wall treatment",
            fireplace: "fireplace look",
            storage: "built-in storage look",
            lighting: "lighting hierarchy"
        };
    }

    if (roomKind === "laundry") {
        return {
            palette: "palette",
            cabinetry: "cabinet look",
            floor: "floor look",
            storage: "storage look"
        };
    }

    if (roomKind === "mudroom") {
        return {
            palette: "palette",
            floor: "floor look",
            storage: "storage look"
        };
    }

    return {
        palette: "palette",
        cabinetry: "cabinet look",
        countertop: "countertop look",
        backsplash: "backsplash look",
        metalFinish: "metal finish",
        floor: "floor look"
    };
}

function buildDominantDesignBriefSummary(dominantDesignBrief = null, roomKind = "kitchen") {
    if (!dominantDesignBrief || typeof dominantDesignBrief !== "object" || Array.isArray(dominantDesignBrief)) {
        return "";
    }

    const labels = getDominantBriefFieldLabels(roomKind);

    return Object.entries(dominantDesignBrief)
        .map(([key, value]) => flattenSection(labels[key] || key, value))
        .filter(Boolean)
        .join(". ");
}

function normalizeSelectedDesignOptions(designOptions, roomKind) {
    if (!designOptions || typeof designOptions !== "object") {
        return {};
    }

    const hasNestedRoomKeys = designOptions.kitchen || designOptions.bathroom || designOptions[roomKind];
    const roomSelections = hasNestedRoomKeys
        ? (designOptions[roomKind] || {})
        : designOptions;

    if (roomKind === "bathroom" && bathroomPaletteHidesTileColors(roomSelections)) {
        const nextSelections = { ...roomSelections };

        delete nextSelections["Tuiles murales - format"];
        delete nextSelections["Tuiles murales - style"];
        delete nextSelections["Couleur tuiles murales"];
        delete nextSelections["Tuiles de sol - format"];
        delete nextSelections["Tuiles de sol - style"];
        delete nextSelections["Couleur tuiles de sol"];

        return nextSelections;
    }

    return roomSelections;
}

function getSegmentLengthFeet(segment, pixelsPerFoot = 10) {
    if (typeof segment?.lengthFeet === "number" && Number.isFinite(segment.lengthFeet)) {
        return segment.lengthFeet;
    }

    const distancePixels = Math.hypot((segment?.x2 || 0) - (segment?.x1 || 0), (segment?.y2 || 0) - (segment?.y1 || 0));
    return distancePixels / pixelsPerFoot;
}

function getPlanPointKey(point) {
    return `${Math.round(point.x)}:${Math.round(point.y)}`;
}

function classifySegmentOrientation(segment) {
    const deltaX = Math.abs((segment?.x2 || 0) - (segment?.x1 || 0));
    const deltaY = Math.abs((segment?.y2 || 0) - (segment?.y1 || 0));

    if (deltaY <= Math.max(2, deltaX * 0.18)) {
        return "horizontal";
    }

    if (deltaX <= Math.max(2, deltaY * 0.18)) {
        return "vertical";
    }

    return "angled";
}

function buildOrderedWallLoop(walls = []) {
    if (!Array.isArray(walls) || walls.length < 3) {
        return null;
    }

    const adjacency = new Map();

    walls.forEach((wall, index) => {
        const start = { x: wall.x1, y: wall.y1 };
        const end = { x: wall.x2, y: wall.y2 };

        [
            { point: start, otherPoint: end },
            { point: end, otherPoint: start }
        ].forEach((entry) => {
            const key = getPlanPointKey(entry.point);
            const entries = adjacency.get(key) || [];
            entries.push({ index, wall, point: entry.point, otherPoint: entry.otherPoint });
            adjacency.set(key, entries);
        });
    });

    if ([...adjacency.values()].some((entries) => entries.length !== 2)) {
        return null;
    }

    const startWall = walls.reduce((bestWall, wall) => {
        const bestX = Math.min(bestWall.x1, bestWall.x2);
        const bestY = Math.min(bestWall.y1, bestWall.y2);
        const currentX = Math.min(wall.x1, wall.x2);
        const currentY = Math.min(wall.y1, wall.y2);

        return currentY < bestY || (currentY === bestY && currentX < bestX) ? wall : bestWall;
    }, walls[0]);
    const startPoint = startWall.y1 < startWall.y2 || (startWall.y1 === startWall.y2 && startWall.x1 <= startWall.x2)
        ? { x: startWall.x1, y: startWall.y1 }
        : { x: startWall.x2, y: startWall.y2 };
    const startWallIndex = walls.indexOf(startWall);
    const firstEndPoint = getPlanPointKey(startPoint) === getPlanPointKey({ x: startWall.x1, y: startWall.y1 })
        ? { x: startWall.x2, y: startWall.y2 }
        : { x: startWall.x1, y: startWall.y1 };
    const usedIndices = new Set([startWallIndex]);
    const orderedWalls = [{ wall: startWall, start: startPoint, end: firstEndPoint }];
    let currentPoint = firstEndPoint;

    while (usedIndices.size < walls.length) {
        const candidates = (adjacency.get(getPlanPointKey(currentPoint)) || []).filter((entry) => !usedIndices.has(entry.index));

        if (candidates.length !== 1) {
            return null;
        }

        const nextWallEntry = candidates[0];
        const wallStart = { x: nextWallEntry.wall.x1, y: nextWallEntry.wall.y1 };
        const wallEnd = { x: nextWallEntry.wall.x2, y: nextWallEntry.wall.y2 };
        const orientedStart = getPlanPointKey(wallStart) === getPlanPointKey(currentPoint) ? wallStart : wallEnd;
        const orientedEnd = getPlanPointKey(wallStart) === getPlanPointKey(currentPoint) ? wallEnd : wallStart;

        orderedWalls.push({ wall: nextWallEntry.wall, start: orientedStart, end: orientedEnd });
        usedIndices.add(nextWallEntry.index);
        currentPoint = orientedEnd;
    }

    return getPlanPointKey(currentPoint) === getPlanPointKey(startPoint) ? orderedWalls : null;
}

function computePolygonAreaSqFt(points = [], pixelsPerFoot = 10) {
    if (!Array.isArray(points) || points.length < 4) {
        return 0;
    }

    const twiceArea = points.slice(0, -1).reduce((total, point, index) => {
        const nextPoint = points[index + 1];
        return total + ((point.x * nextPoint.y) - (nextPoint.x * point.y));
    }, 0);

    return (Math.abs(twiceArea) / 2) / (pixelsPerFoot ** 2);
}

function summarizeRoomShape(plan) {
    const walls = Array.isArray(plan?.walls) ? plan.walls : [];
    const doors = Array.isArray(plan?.doors) ? plan.doors : [];
    const windows = Array.isArray(plan?.windows) ? plan.windows : [];
    const pixelsPerFoot = plan?.scale?.pixelsPerFoot || 10;

    if (walls.length === 0) {
        return "";
    }

    const orderedLoop = buildOrderedWallLoop(walls);
    const isClosed = Array.isArray(orderedLoop) && orderedLoop.length === walls.length;
    const orderedSegments = isClosed
        ? orderedLoop
        : walls.map((wall) => ({ wall, start: { x: wall.x1, y: wall.y1 }, end: { x: wall.x2, y: wall.y2 } }));
    const orientationCounts = orderedSegments.reduce((counts, segment) => {
        counts[classifySegmentOrientation(segment.wall)] += 1;
        return counts;
    }, { horizontal: 0, vertical: 0, angled: 0 });
    const enclosedAreaSqFt = isClosed
        ? computePolygonAreaSqFt([...orderedLoop.map((segment) => segment.start), orderedLoop[0].start], pixelsPerFoot)
        : 0;

    let cornerCount = 0;
    let rightAngleCount = 0;

    if (isClosed) {
        orderedLoop.forEach((segment, index) => {
            const nextSegment = orderedLoop[(index + 1) % orderedLoop.length];
            const vectorA = { x: segment.end.x - segment.start.x, y: segment.end.y - segment.start.y };
            const vectorB = { x: nextSegment.end.x - nextSegment.start.x, y: nextSegment.end.y - nextSegment.start.y };
            const magnitudeA = Math.hypot(vectorA.x, vectorA.y);
            const magnitudeB = Math.hypot(vectorB.x, vectorB.y);

            if (!magnitudeA || !magnitudeB) {
                return;
            }

            const angle = Math.acos(Math.max(-1, Math.min(1, ((vectorA.x * vectorB.x) + (vectorA.y * vectorB.y)) / (magnitudeA * magnitudeB)))) * (180 / Math.PI);

            if (angle > 20) {
                cornerCount += 1;
            }

            if (Math.abs(angle - 90) <= 18) {
                rightAngleCount += 1;
            }
        });
    }

    let shapeLabel = isClosed ? "closed room shell" : "partial room outline";

    if (isClosed && orientationCounts.angled === 0 && rightAngleCount === 4 && cornerCount === 4) {
        shapeLabel = "rectangular room";
    } else if (isClosed && orientationCounts.angled === 0 && rightAngleCount === 6 && cornerCount === 6) {
        shapeLabel = "L-shaped room";
    } else if (isClosed && orientationCounts.angled === 0 && rightAngleCount >= 8 && cornerCount >= 8) {
        shapeLabel = "U-shaped or articulated room";
    } else if (isClosed && orientationCounts.angled > 0) {
        shapeLabel = "angled room";
    } else if (isClosed) {
        shapeLabel = "irregular closed room";
    }

    const perimeterSummary = orderedSegments
        .slice(0, 10)
        .map((segment, index) => `wall ${index + 1}: ${formatFeet(getSegmentLengthFeet(segment.wall, pixelsPerFoot))} ${classifySegmentOrientation(segment.wall)}`)
        .join(", ");
    const openingsSummary = `${doors.length} door${doors.length === 1 ? "" : "s"} and ${windows.length} window${windows.length === 1 ? "" : "s"}`;

    return isClosed
        ? `Room shape analysis: the plan forms a ${shapeLabel} with ${walls.length} perimeter walls, about ${Math.round(enclosedAreaSqFt || 0)} sq ft enclosed area, and ${openingsSummary}. Perimeter sequence: ${perimeterSummary}.`
        : `Room shape analysis: the drawing is a partial room outline with ${walls.length} measured walls and ${openingsSummary}. Keep the generated room shell faithful to these drawn directions and lengths instead of defaulting to a generic rectangle. Perimeter cues: ${perimeterSummary}.`;
}

function summarizeRoomBounds(plan) {
    const items = [...plan.walls, ...plan.doors, ...plan.windows];

    if (items.length === 0) {
        return "";
    }

    const points = items.flatMap((item) => [
        { x: item.x1, y: item.y1 },
        { x: item.x2, y: item.y2 }
    ]);
    const minX = Math.min(...points.map((point) => point.x));
    const maxX = Math.max(...points.map((point) => point.x));
    const minY = Math.min(...points.map((point) => point.y));
    const maxY = Math.max(...points.map((point) => point.y));
    const pixelsPerFoot = plan.scale?.pixelsPerFoot || null;

    if (!pixelsPerFoot) {
        return `Overall plan bounds: ${Math.round(maxX - minX)} px by ${Math.round(maxY - minY)} px.`;
    }

    return `Overall plan bounds: ${((maxX - minX) / pixelsPerFoot).toFixed(1)} ft by ${((maxY - minY) / pixelsPerFoot).toFixed(1)} ft.`;
}

function buildTrackedMaterialHintsSummary(trackedMaterialHints = []) {
    if (!Array.isArray(trackedMaterialHints) || trackedMaterialHints.length === 0) {
        return "";
    }

    const validHints = trackedMaterialHints
        .filter((hint) => hint && hint.category && hint.product)
        .slice(0, 12);

    if (validHints.length === 0) {
        return "";
    }

    const lines = validHints.map((hint) => {
        const parts = [hint.category, hint.product];

        if (hint.merchant) {
            parts.push(`from ${hint.merchant}`);
        }

        if (hint.finish) {
            parts.push(hint.finish);
        }

        return parts.join(" — ");
    });

    return `The client has selected specific real-world products for this renovation: ${lines.join("; ")}. Incorporate these material choices faithfully in the render — match the colors, textures, and style of the selected products as closely as possible.`;
}

const ROOM_CROSS_CONTAMINATION_EXCLUSIONS = {
    kitchen: "Do not include any toilet, bathtub, shower, or bed.",
    bathroom: "Do not include any kitchen cabinets, cooktop, stove, oven, refrigerator, or bed.",
    "powder-room": "Do not include any shower, bathtub, kitchen cabinets, appliances, or bed.",
    laundry: "Do not include any toilet, shower, cooktop, oven, or bed.",
    mudroom: "Do not include any toilet, shower, cooktop, oven, washer, dryer, or bed.",
    kitchenette: "Do not include any toilet, bathtub, shower, or bed.",
    bedroom: "Do not include any toilet, bathtub, shower, cooktop, oven, or kitchen cabinets.",
    "living-room": "Do not include any toilet, bathtub, shower, cooktop, oven, or kitchen cabinets."
};

function buildPromptFromPayload({ plan, designOptions, dominantDesignBrief = null, conceptDirection = null, roomType, roomKind, imageSize, referenceImage, trackedMaterialHints = [] }) {
    const pixelsPerFoot = plan.scale?.pixelsPerFoot || null;
    const normalizedRoomKind = normalizeEstimateRoomKind(roomKind, "kitchen");
    const roomDefinition = getRoomPromptDefinition(normalizedRoomKind);
    const planSummary = [
        describeSegments(plan.walls, "wall", pixelsPerFoot),
        describeSegments(plan.doors, "door", pixelsPerFoot),
        describeSegments(plan.windows, "window", pixelsPerFoot)
    ].join(", ");

    const relevantDesignOptions = normalizeSelectedDesignOptions(designOptions, normalizedRoomKind);
    const designSummary = Object.entries(relevantDesignOptions)
        .map(([sectionName, sectionValue]) => flattenSection(sectionName, sectionValue))
        .filter(Boolean)
        .join(". ");
    const dominantDesignSummary = buildDominantDesignBriefSummary(dominantDesignBrief, normalizedRoomKind);
    const conceptDirectionGuidance = buildConceptDirectionGuidance(conceptDirection);
    const criticalOptionRules = buildCriticalOptionRules(relevantDesignOptions, normalizedRoomKind);

    const referenceSummary = referenceImage
        ? `A reference room photo is attached. Use its visible room proportions, opening positions, camera perspective and dimensional cues as guidance. ${referenceImage.note ? `Reference note: ${referenceImage.note}.` : ""}`
        : "No reference room photo was provided.";
    const trackedMaterialSummary = buildTrackedMaterialHintsSummary(trackedMaterialHints);
    const crossContaminationExclusion = ROOM_CROSS_CONTAMINATION_EXCLUSIONS[normalizedRoomKind] || "";

    return [
        `Photorealistic ${roomType || `${roomDefinition.label} interior design`} render, ultra-detailed 4K architectural visualization.`,
        `Generate a ${roomDefinition.label} only.`,
        roomDefinition.focus,
        crossContaminationExclusion,
        `Room plan data: ${planSummary}.`,
        summarizeRoomShape(plan),
        summarizeRoomBounds(plan),
        dominantDesignSummary
            ? `Dominant ${roomDefinition.title.toLowerCase()} directions: ${dominantDesignSummary}.`
            : `Selected ${roomDefinition.title.toLowerCase()} options: ${designSummary}.`,
        trackedMaterialSummary,
        conceptDirectionGuidance,
        criticalOptionRules,
        referenceSummary,
        `Requested output size: ${imageSize || "3840x2160"}.`,
        `Respect the measured walls, doors, and windows, and integrate the selected ${roomDefinition.label} specifications faithfully.`,
        "No text, no watermark, no people, no distorted geometry."
    ].filter(Boolean).join(" ");
}

module.exports = {
    buildPromptFromPayload
};