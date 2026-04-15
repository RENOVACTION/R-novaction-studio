export function isPlannerWallOccludingCamera(wall, cameraPosition, cutawayThreshold = -0.08) {
    if (!wall || !cameraPosition) {
        return false;
    }

    const startX = Number(wall?.start?.x);
    const startZ = Number(wall?.start?.z);
    const endX = Number(wall?.end?.x);
    const endZ = Number(wall?.end?.z);
    const inwardNormalX = Number(wall?.inwardNormal?.x);
    const inwardNormalZ = Number(wall?.inwardNormal?.z);

    if (![startX, startZ, endX, endZ, inwardNormalX, inwardNormalZ].every(Number.isFinite)) {
        return false;
    }

    const centerX = (startX + endX) / 2;
    const centerZ = (startZ + endZ) / 2;
    const inwardDot = ((Number(cameraPosition.x) - centerX) * inwardNormalX) + ((Number(cameraPosition.z) - centerZ) * inwardNormalZ);

    return inwardDot < cutawayThreshold;
}

export function getPlannerWallCutawayState({
    wall,
    cameraPosition,
    wallOpacity = 1,
    cutawayWallOpacity = 0.16,
    openingOpacityMultiplier = 1,
    cutawayOpeningOpacityMultiplier = 0.14,
    edgeOpacityMultiplier = 1,
    cutawayEdgeOpacityMultiplier = 0.18,
    cutawayThreshold = -0.08
} = {}) {
    const isCutaway = isPlannerWallOccludingCamera(wall, cameraPosition, cutawayThreshold);

    return {
        isCutaway,
        wallOpacity: isCutaway ? cutawayWallOpacity : wallOpacity,
        openingOpacityMultiplier: isCutaway ? cutawayOpeningOpacityMultiplier : openingOpacityMultiplier,
        edgeOpacityMultiplier: isCutaway ? cutawayEdgeOpacityMultiplier : edgeOpacityMultiplier,
        showBaseboard: !isCutaway
    };
}