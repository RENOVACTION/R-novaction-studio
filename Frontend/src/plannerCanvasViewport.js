const IDENTITY_VIEWPORT = {
    scale: 1,
    offsetX: 0,
    offsetY: 0
};

function collectCanvasPoints({ walls = [], doors = [], windows = [], cameras = [] }) {
    const segmentPoints = [...walls, ...doors, ...windows].flatMap((segment) => [
        { x: segment.x1, y: segment.y1 },
        { x: segment.x2, y: segment.y2 }
    ]);
    const cameraPoints = cameras.flatMap((camera) => [
        { x: camera.x, y: camera.y },
        { x: camera.lookAtX, y: camera.lookAtY }
    ]);

    return [...segmentPoints, ...cameraPoints].filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
}

export function computePlannerCanvasViewport(
    geometry,
    {
        canvasWidth = 800,
        canvasHeight = 600,
        paddingX = 88,
        paddingY = 74,
        // Allow the auto-fit to zoom much further out so large rooms
        // (sous-sols, lofts, plans complets jusqu'à 100×100 pi) restent
        // visibles dans la planche 2D au lieu d'être coupés. Un mur de
        // 42 pi à 20 px/pi = 840 px de monde — il faut pouvoir descendre
        // bien en dessous de 1.0 pour que la planche 800×600 l'affiche
        // au complet.
        minScale = 0.18,
        maxScale = 2.4
    } = {}
) {
    const points = collectCanvasPoints(geometry || {});

    if (!points.length) {
        return IDENTITY_VIEWPORT;
    }

    const xValues = points.map((point) => point.x);
    const yValues = points.map((point) => point.y);
    const minX = Math.min(...xValues);
    const maxX = Math.max(...xValues);
    const minY = Math.min(...yValues);
    const maxY = Math.max(...yValues);
    const contentWidth = Math.max(maxX - minX, 1);
    const contentHeight = Math.max(maxY - minY, 1);
    const availableWidth = Math.max(canvasWidth - (paddingX * 2), 1);
    const availableHeight = Math.max(canvasHeight - (paddingY * 2), 1);
    const scale = Math.max(minScale, Math.min(maxScale, Math.min(availableWidth / contentWidth, availableHeight / contentHeight)));

    return {
        scale,
        offsetX: ((canvasWidth - (contentWidth * scale)) / 2) - (minX * scale),
        offsetY: ((canvasHeight - (contentHeight * scale)) / 2) - (minY * scale)
    };
}

export function projectPlannerCanvasPoint(point, viewport = IDENTITY_VIEWPORT) {
    if (!point) {
        return null;
    }

    return {
        ...point,
        x: (point.x * viewport.scale) + viewport.offsetX,
        y: (point.y * viewport.scale) + viewport.offsetY
    };
}

export function unprojectPlannerCanvasPoint(point, viewport = IDENTITY_VIEWPORT) {
    if (!point) {
        return null;
    }

    return {
        x: (point.x - viewport.offsetX) / viewport.scale,
        y: (point.y - viewport.offsetY) / viewport.scale
    };
}

export function projectPlannerCanvasSegment(segment, viewport = IDENTITY_VIEWPORT) {
    if (!segment) {
        return null;
    }

    const start = projectPlannerCanvasPoint({ x: segment.x1, y: segment.y1 }, viewport);
    const end = projectPlannerCanvasPoint({ x: segment.x2, y: segment.y2 }, viewport);

    return {
        ...segment,
        x1: start.x,
        y1: start.y,
        x2: end.x,
        y2: end.y
    };
}

export function projectPlannerCanvasPolygon(points = [], viewport = IDENTITY_VIEWPORT) {
    return points.map((point) => projectPlannerCanvasPoint(point, viewport));
}
