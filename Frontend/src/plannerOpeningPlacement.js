function clampNumber(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function getSegmentProjection(point, segment) {
    if (!point || !segment) {
        return null;
    }

    const deltaX = segment.x2 - segment.x1;
    const deltaY = segment.y2 - segment.y1;
    const lengthSquared = (deltaX ** 2) + (deltaY ** 2);

    if (lengthSquared === 0) {
        return null;
    }

    const ratio = (((point.x - segment.x1) * deltaX) + ((point.y - segment.y1) * deltaY)) / lengthSquared;
    const clampedRatio = clampNumber(ratio, 0, 1);

    return {
        ratio,
        clampedRatio,
        lengthPixels: Math.sqrt(lengthSquared),
        point: {
            x: segment.x1 + (deltaX * clampedRatio),
            y: segment.y1 + (deltaY * clampedRatio)
        }
    };
}

export function findNearestWallPlacement(point, walls = [], tolerancePixels = 18) {
    let bestMatch = null;

    walls.forEach((wall) => {
        const projection = getSegmentProjection(point, wall);

        if (!projection) {
            return;
        }

        const distance = Math.hypot(point.x - projection.point.x, point.y - projection.point.y);

        if (distance > tolerancePixels) {
            return;
        }

        if (!bestMatch || distance < bestMatch.distance) {
            bestMatch = {
                wall,
                anchorRatio: projection.clampedRatio,
                anchorPoint: projection.point,
                wallLengthPixels: projection.lengthPixels,
                distance
            };
        }
    });

    return bestMatch;
}

export function resolveWallConstrainedOpeningSegment({
    wall,
    anchorRatio,
    targetPoint,
    lengthFeet,
    pixelsPerFoot,
    edgeClearanceFeet = 0.25
}) {
    const projection = getSegmentProjection(targetPoint, wall);

    if (!projection || !Number.isFinite(anchorRatio) || !Number.isFinite(lengthFeet) || !Number.isFinite(pixelsPerFoot) || pixelsPerFoot <= 0) {
        return null;
    }

    const wallLengthPixels = projection.lengthPixels;
    const requestedLengthPixels = Math.max(0, lengthFeet) * pixelsPerFoot;
    const edgeClearancePixels = Math.max(0, edgeClearanceFeet) * pixelsPerFoot;
    const availablePixels = Math.max(0, wallLengthPixels - (edgeClearancePixels * 2));

    if (availablePixels <= 0) {
        return null;
    }

    const clampedLengthPixels = Math.min(requestedLengthPixels, availablePixels);
    const openingRatio = clampedLengthPixels / wallLengthPixels;
    const edgeClearanceRatio = edgeClearancePixels / wallLengthPixels;
    const desiredDirection = projection.clampedRatio >= anchorRatio ? 1 : -1;

    let startRatio;
    let endRatio;

    if (desiredDirection >= 0) {
        startRatio = clampNumber(anchorRatio, edgeClearanceRatio, 1 - edgeClearanceRatio - openingRatio);
        endRatio = startRatio + openingRatio;
    } else {
        endRatio = clampNumber(anchorRatio, edgeClearanceRatio + openingRatio, 1 - edgeClearanceRatio);
        startRatio = endRatio - openingRatio;
    }

    const deltaX = wall.x2 - wall.x1;
    const deltaY = wall.y2 - wall.y1;

    return {
        wallId: wall.id,
        startRatio,
        endRatio,
        startPoint: {
            x: Math.round(wall.x1 + (deltaX * startRatio)),
            y: Math.round(wall.y1 + (deltaY * startRatio))
        },
        endPoint: {
            x: Math.round(wall.x1 + (deltaX * endRatio)),
            y: Math.round(wall.y1 + (deltaY * endRatio))
        },
        lengthFeet: Number((clampedLengthPixels / pixelsPerFoot).toFixed(2))
    };
}

export function repositionOpeningAlongWall({
    opening,
    wall,
    dragPoint,
    pixelsPerFoot,
    edgeClearanceFeet = 0.25
}) {
    if (!opening || !wall || !dragPoint || !Number.isFinite(pixelsPerFoot) || pixelsPerFoot <= 0) {
        return null;
    }

    const projection = getSegmentProjection(dragPoint, wall);

    if (!projection) {
        return null;
    }

    const wallLengthPixels = projection.lengthPixels;
    const openingLengthPixels = opening.lengthFeet * pixelsPerFoot;
    const edgeClearancePixels = Math.max(0, edgeClearanceFeet) * pixelsPerFoot;
    const openingRatio = openingLengthPixels / wallLengthPixels;
    const edgeClearanceRatio = edgeClearancePixels / wallLengthPixels;

    const centerRatio = clampNumber(
        projection.clampedRatio,
        edgeClearanceRatio + (openingRatio / 2),
        1 - edgeClearanceRatio - (openingRatio / 2)
    );

    const startRatio = centerRatio - (openingRatio / 2);
    const endRatio = centerRatio + (openingRatio / 2);

    const deltaX = wall.x2 - wall.x1;
    const deltaY = wall.y2 - wall.y1;

    return {
        x1: Math.round(wall.x1 + (deltaX * startRatio)),
        y1: Math.round(wall.y1 + (deltaY * startRatio)),
        x2: Math.round(wall.x1 + (deltaX * endRatio)),
        y2: Math.round(wall.y1 + (deltaY * endRatio)),
        lengthFeet: opening.lengthFeet
    };
}