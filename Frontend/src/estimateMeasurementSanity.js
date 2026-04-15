function clampNumber(value, min, max) {
    const normalizedValue = Number.isFinite(value) ? value : min;

    return Math.min(Math.max(normalizedValue, min), max);
}

function roundToTenth(value) {
    return Math.round(Math.max(Number(value) || 0, 0) * 10) / 10;
}

function computeRatio(left = 0, right = 0) {
    const normalizedLeft = Math.max(Number(left) || 0, 0);
    const normalizedRight = Math.max(Number(right) || 0, 0);

    if (normalizedLeft <= 0 || normalizedRight <= 0) {
        return 1;
    }

    return Math.max(normalizedLeft, normalizedRight) / Math.max(Math.min(normalizedLeft, normalizedRight), 1);
}

export function shouldPreferPlanRoomEnvelope({
    planAreaSqFt = 0,
    planWallLinearFeet = 0,
    wallCount = 0,
    closedRoom = false,
    manualWidthFeet = 0,
    manualLengthFeet = 0
}) {
    const normalizedPlanAreaSqFt = Math.max(Number(planAreaSqFt) || 0, 0);
    const normalizedPlanWallLinearFeet = Math.max(Number(planWallLinearFeet) || 0, 0);
    const normalizedManualWidthFeet = Math.max(Number(manualWidthFeet) || 0, 0);
    const normalizedManualLengthFeet = Math.max(Number(manualLengthFeet) || 0, 0);

    if (normalizedManualWidthFeet <= 0 || normalizedManualLengthFeet <= 0) {
        return false;
    }

    const manualAreaSqFt = normalizedManualWidthFeet * normalizedManualLengthFeet;
    const manualWallLinearFeet = 2 * (normalizedManualWidthFeet + normalizedManualLengthFeet);
    const hasReliablePlanEnvelope = Boolean((closedRoom || wallCount >= 4) && normalizedPlanAreaSqFt > 0 && normalizedPlanWallLinearFeet > 0);

    if (!hasReliablePlanEnvelope) {
        return false;
    }

    const areaRatio = computeRatio(normalizedPlanAreaSqFt, manualAreaSqFt);
    const wallRatio = computeRatio(normalizedPlanWallLinearFeet, manualWallLinearFeet);
    const areaDelta = Math.abs(manualAreaSqFt - normalizedPlanAreaSqFt);
    const wallDelta = Math.abs(manualWallLinearFeet - normalizedPlanWallLinearFeet);

    return (normalizedPlanAreaSqFt <= 70 && manualAreaSqFt >= normalizedPlanAreaSqFt * 1.45)
        || (areaRatio >= 1.55 && areaDelta >= 24)
        || (wallRatio >= 1.28 && wallDelta >= 8);
}

export function shouldIgnoreKitchenManualCabinetMeasurements({
    roomAreaSqFt = 0,
    wallLinearFeet = 0,
    lowerLinearFeet = 0,
    upperLinearFeet = 0,
    islandLinearFeet = 0
}) {
    const normalizedRoomAreaSqFt = Math.max(Number(roomAreaSqFt) || 0, 0);
    const normalizedWallLinearFeet = Math.max(Number(wallLinearFeet) || 0, 0);
    const normalizedLowerLinearFeet = Math.max(Number(lowerLinearFeet) || 0, 0);
    const normalizedUpperLinearFeet = Math.max(Number(upperLinearFeet) || 0, 0);
    const normalizedIslandLinearFeet = Math.max(Number(islandLinearFeet) || 0, 0);

    if (normalizedRoomAreaSqFt <= 0 || normalizedWallLinearFeet <= 0) {
        return false;
    }

    const compactEnvelope = normalizedRoomAreaSqFt <= 70 && normalizedWallLinearFeet <= 32;

    if (!compactEnvelope) {
        return false;
    }

    const totalLinearFeet = normalizedLowerLinearFeet + normalizedUpperLinearFeet + normalizedIslandLinearFeet;
    const lowerLimit = Math.max(6.75, normalizedWallLinearFeet * 0.28);
    const upperLimit = Math.max(5.25, normalizedWallLinearFeet * 0.2);
    const totalLimit = Math.max(11.5, normalizedWallLinearFeet * 0.52);

    return normalizedIslandLinearFeet > 0.75
        || normalizedLowerLinearFeet > lowerLimit
        || normalizedUpperLinearFeet > upperLimit
        || totalLinearFeet > totalLimit;
}

export function getKitchenCabinetFallbackLinearFeet({
    roomAreaSqFt = 0,
    wallLinearFeet = 0,
    perimeterLinearFeet = 0,
    explicitCompactLayout = false
}) {
    const normalizedRoomAreaSqFt = Math.max(Number(roomAreaSqFt) || 0, 0);
    const normalizedWallLinearFeet = Math.max(Number(wallLinearFeet) || 0, 0);
    const normalizedPerimeterLinearFeet = Math.max(Number(perimeterLinearFeet) || 0, 0);
    const compactEnvelope = Boolean(
        explicitCompactLayout
        || (normalizedRoomAreaSqFt > 0 && normalizedRoomAreaSqFt <= 70 && normalizedWallLinearFeet <= 32)
    );

    if (compactEnvelope) {
        const lowerLinearFeet = clampNumber(
            normalizedPerimeterLinearFeet > 0
                ? normalizedPerimeterLinearFeet * 0.98
                : normalizedWallLinearFeet * 0.23,
            4.5,
            6.8
        );
        const upperLinearFeet = clampNumber(lowerLinearFeet * 0.56, 0, 4.25);

        return {
            compactEnvelope: true,
            lowerLinearFeet: roundToTenth(lowerLinearFeet),
            upperLinearFeet: roundToTenth(upperLinearFeet)
        };
    }

    const lowerLinearFeet = Math.max(
        Math.min(normalizedPerimeterLinearFeet > 0 ? normalizedPerimeterLinearFeet * 0.95 : 0, 28),
        Math.min(Math.max(normalizedWallLinearFeet * 0.34, 10), 24)
    );

    return {
        compactEnvelope: false,
        lowerLinearFeet: roundToTenth(lowerLinearFeet),
        upperLinearFeet: roundToTenth(Math.min(Math.max(lowerLinearFeet * 0.72, 6), 20))
    };
}