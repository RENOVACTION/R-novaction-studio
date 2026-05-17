export const PLANNER_VISUAL_MODE_OPTIONS = Object.freeze([
    { id: "presentation", labelFr: "Presentation", labelEn: "Presentation" },
    { id: "schematic", labelFr: "Schema", labelEn: "Schematic" }
]);

export const PLANNER_PRESENTATION_ORBIT = Object.freeze({ yaw: -0.56, pitch: 0.34, zoom: 1.38 });
export const PLANNER_SCHEMATIC_ORBIT = Object.freeze({ yaw: 0, pitch: 0.22, zoom: 1.12 });

export function normalizePlannerVisualMode(value = "") {
    return String(value || "").trim().toLowerCase() === "schematic" ? "schematic" : "presentation";
}

export function getPlannerVisualModeConfig(value = "") {
    const normalizedValue = normalizePlannerVisualMode(value);

    if (normalizedValue === "schematic") {
        return {
            id: "schematic",
            showGrid: true,
            showBaseboards: false,
            showCeiling: false,
            background: 0xf7f1e7,
            fog: 0xf1ebe1,
            toneMappingExposure: 1,
            cameraRadiusScale: 1.04,
            targetYFactor: 0.45,
            fov: 48,
            gridPrimaryOpacity: 0.24,
            gridSecondaryOpacity: 0.12,
            edgeOpacityMultiplier: 1.34,
            fixtureEdgeOpacityMultiplier: 1.18,
            openingGlassOpacity: 0.22,
            wallOpacity: 0.98,
            cutawayWallOpacity: 0.24,
            cutawayCeilingOpacity: 0.18,
            cutawayCeilingEdgeOpacityMultiplier: 0.28,
            cutawayOpeningOpacityMultiplier: 0.18,
            cutawayWallEdgeOpacityMultiplier: 0.3,
            cutawayThreshold: -0.08,
            wallEdgeColor: 0xc8c7c2,
            floorEdgeColor: 0xc7baa8,
            ceilingEdgeColor: 0xd7d0c7
        };
    }

    return {
        id: "presentation",
        showGrid: false,
        showBaseboards: true,
        showCeiling: true,
        background: 0xeae3d8,
        fog: 0xeae3d8,
        toneMappingExposure: 1.18,
        cameraRadiusScale: 0.82,
        targetYFactor: 0.42,
        fov: 43,
        gridPrimaryOpacity: 0.04,
        gridSecondaryOpacity: 0.02,
        edgeOpacityMultiplier: 0.72,
        fixtureEdgeOpacityMultiplier: 0.84,
        openingGlassOpacity: 0.46,
        wallOpacity: 1,
        cutawayWallOpacity: 0.14,
        cutawayCeilingOpacity: 0.14,
        cutawayCeilingEdgeOpacityMultiplier: 0.22,
        cutawayOpeningOpacityMultiplier: 0.12,
        cutawayWallEdgeOpacityMultiplier: 0.14,
        cutawayThreshold: -0.08,
        wallEdgeColor: 0xd8cdc1,
        floorEdgeColor: 0xcdbfae,
        ceilingEdgeColor: 0xdad0c4
    };
}

export function getDefaultPlannerPreviewOrbit(value = "") {
    return normalizePlannerVisualMode(value) === "schematic"
        ? PLANNER_SCHEMATIC_ORBIT
        : PLANNER_PRESENTATION_ORBIT;
}

export function resolveDefaultFixedPresetId(value = "") {
    return normalizePlannerVisualMode(value) === "schematic" ? "front" : "hero";
}