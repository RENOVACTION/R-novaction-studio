const { createHttpError } = require("../utils/validateInput");
const { normalizeEstimateRoomKind } = require("../utils/estimateRoomKind");
const {
    DEFAULT_LOCAL_USER_ID,
    deleteProject,
    deleteProjectVersion,
    getProjectVersionById,
    listProjects,
    listProjectVersions,
    listUsers,
    saveProjectVersion,
    saveUser
} = require("../services/projectStore");

function normalizeProjectStoreUserId(value) {
    return typeof value === "string" && value.trim() ? value.trim() : "";
}

function normalizeProjectUserPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Le compte utilisateur doit etre un objet JSON valide.");
    }

    const displayName = typeof payload.displayName === "string"
        ? payload.displayName.trim()
        : (typeof payload.name === "string" ? payload.name.trim() : "");

    if (!displayName) {
        throw createHttpError(400, "Le nom du compte est obligatoire.");
    }

    return {
        id: typeof payload.id === "string" && payload.id.trim() ? payload.id.trim() : "",
        displayName,
        email: typeof payload.email === "string" ? payload.email.trim() : ""
    };
}

function normalizeProjectVersionPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Le projet doit etre un objet JSON valide.");
    }

    return {
        ...payload,
        id: typeof payload.id === "string" && payload.id.trim() ? payload.id.trim() : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        userId: typeof payload.userId === "string" && payload.userId.trim() ? payload.userId.trim() : DEFAULT_LOCAL_USER_ID,
        userDisplayName: typeof payload.userDisplayName === "string" ? payload.userDisplayName.trim() : "",
        userEmail: typeof payload.userEmail === "string" ? payload.userEmail.trim() : "",
        projectId: typeof payload.projectId === "string" ? payload.projectId.trim() : "",
        createdAt: typeof payload.createdAt === "string" && payload.createdAt.trim() ? payload.createdAt.trim() : new Date().toISOString(),
        projectName: typeof payload.projectName === "string" && payload.projectName.trim() ? payload.projectName.trim() : "Projet Rénovaction Studio",
        plan: payload.plan && typeof payload.plan === "object" ? payload.plan : null,
        countertopMeasurements: payload.countertopMeasurements && typeof payload.countertopMeasurements === "object" ? payload.countertopMeasurements : null,
        cabinetMeasurements: payload.cabinetMeasurements && typeof payload.cabinetMeasurements === "object" ? payload.cabinetMeasurements : null,
        tileMeasurements: payload.tileMeasurements && typeof payload.tileMeasurements === "object" ? payload.tileMeasurements : null,
        contractorPricingDraftsByRoom: payload.contractorPricingDraftsByRoom && typeof payload.contractorPricingDraftsByRoom === "object" ? payload.contractorPricingDraftsByRoom : null,
        roomDimensionsByRoom: payload.roomDimensionsByRoom && typeof payload.roomDimensionsByRoom === "object" ? payload.roomDimensionsByRoom : null,
        materialBoardLocksByRoom: payload.materialBoardLocksByRoom && typeof payload.materialBoardLocksByRoom === "object" ? payload.materialBoardLocksByRoom : null,
        estimateSnapshotsByRoom: payload.estimateSnapshotsByRoom && typeof payload.estimateSnapshotsByRoom === "object" ? payload.estimateSnapshotsByRoom : null,
        studioDossiersByRoom: payload.studioDossiersByRoom && typeof payload.studioDossiersByRoom === "object" ? payload.studioDossiersByRoom : null,
        trackedMaterialProductsByRoom: payload.trackedMaterialProductsByRoom && typeof payload.trackedMaterialProductsByRoom === "object" ? payload.trackedMaterialProductsByRoom : null,
        projectExclusions: payload.projectExclusions && typeof payload.projectExclusions === "object" ? payload.projectExclusions : null,
        clientTermsByRoom: payload.clientTermsByRoom && typeof payload.clientTermsByRoom === "object" ? payload.clientTermsByRoom : null,
        commercialAdjustmentsByRoom: payload.commercialAdjustmentsByRoom && typeof payload.commercialAdjustmentsByRoom === "object" ? payload.commercialAdjustmentsByRoom : null,
        propertyContextByRoom: payload.propertyContextByRoom && typeof payload.propertyContextByRoom === "object" ? payload.propertyContextByRoom : null,
        materialConfirmations: payload.materialConfirmations && typeof payload.materialConfirmations === "object" ? payload.materialConfirmations : null,
        selections: payload.selections && typeof payload.selections === "object" ? payload.selections : {},
        targetRoomKind: normalizeEstimateRoomKind(payload.targetRoomKind, "kitchen"),
        imageSize: typeof payload.imageSize === "string" && payload.imageSize.trim() ? payload.imageSize.trim() : "3840x2160",
        useReferencePhoto: Boolean(payload.useReferencePhoto),
        referencePhoto: payload.referencePhoto && typeof payload.referencePhoto === "object" ? payload.referencePhoto : null,
        referencePhotoName: typeof payload.referencePhotoName === "string" ? payload.referencePhotoName : "",
        referencePhotoNote: typeof payload.referencePhotoNote === "string" ? payload.referencePhotoNote : "",
        submissionAfterPhoto: payload.submissionAfterPhoto && typeof payload.submissionAfterPhoto === "object" ? payload.submissionAfterPhoto : null,
        submissionAfterPhotoName: typeof payload.submissionAfterPhotoName === "string" ? payload.submissionAfterPhotoName : "",
        generationResult: payload.generationResult && typeof payload.generationResult === "object" ? payload.generationResult : null,
        generationHistory: Array.isArray(payload.generationHistory) ? payload.generationHistory : [],
        editBaseImage: payload.editBaseImage && typeof payload.editBaseImage === "object" ? payload.editBaseImage : null,
        photoEditBaseImage: payload.photoEditBaseImage && typeof payload.photoEditBaseImage === "object" ? payload.photoEditBaseImage : null,
        comparisonImage: payload.comparisonImage && typeof payload.comparisonImage === "object" ? payload.comparisonImage : null,
        precisionSession: payload.precisionSession && typeof payload.precisionSession === "object" ? payload.precisionSession : null,
        generationMode: typeof payload.generationMode === "string" ? payload.generationMode : "rich",
        editTargetElement: typeof payload.editTargetElement === "string" ? payload.editTargetElement : "",
        editInstruction: typeof payload.editInstruction === "string" ? payload.editInstruction : "",
        directEditPrompt: typeof payload.directEditPrompt === "string" ? payload.directEditPrompt : "",
        inpaintMask: payload.inpaintMask && typeof payload.inpaintMask === "object" ? payload.inpaintMask : null,
        inpaintMaskName: typeof payload.inpaintMaskName === "string" ? payload.inpaintMaskName : "",
        inpaintNegativePrompt: typeof payload.inpaintNegativePrompt === "string" ? payload.inpaintNegativePrompt : "",
        inpaintPromptStrength: typeof payload.inpaintPromptStrength === "string" ? payload.inpaintPromptStrength : "0.8",
        productReferenceUrl: typeof payload.productReferenceUrl === "string" ? payload.productReferenceUrl : "",
        productReferenceImage: payload.productReferenceImage && typeof payload.productReferenceImage === "object" ? payload.productReferenceImage : null,
        productReferenceImageName: typeof payload.productReferenceImageName === "string" ? payload.productReferenceImageName : "",
        roomInspirationImage: payload.roomInspirationImage && typeof payload.roomInspirationImage === "object" ? payload.roomInspirationImage : null,
        roomInspirationImageName: typeof payload.roomInspirationImageName === "string" ? payload.roomInspirationImageName : "",
        analyzedProductReference: payload.analyzedProductReference && typeof payload.analyzedProductReference === "object" ? payload.analyzedProductReference : null,
        useAnalyzedProductReference: Boolean(payload.useAnalyzedProductReference),
        photoAnalysis: typeof payload.photoAnalysis === "string" ? payload.photoAnalysis : "",
        selectedPresetIds: payload.selectedPresetIds && typeof payload.selectedPresetIds === "object" ? payload.selectedPresetIds : { kitchen: "", bathroom: "" },
        lockedConstraintIds: payload.lockedConstraintIds && typeof payload.lockedConstraintIds === "object" ? payload.lockedConstraintIds : { kitchen: [], bathroom: [] },
        pricingTierByRoom: payload.pricingTierByRoom && typeof payload.pricingTierByRoom === "object" ? payload.pricingTierByRoom : null,
        viewMode: payload.viewMode === "client" ? "client" : "contractor",
        simplePrompt: typeof payload.simplePrompt === "string" ? payload.simplePrompt : "",
        photoEditPrompt: typeof payload.photoEditPrompt === "string" ? payload.photoEditPrompt : ""
    };
}

async function getProjectVersions(req, res, next) {
    try {
        const userId = typeof req.query?.userId === "string" ? req.query.userId.trim() : "";
        const projectId = typeof req.query?.projectId === "string" ? req.query.projectId.trim() : "";
        const [projectVersions, projects] = await Promise.all([
            listProjectVersions({ userId, projectId }),
            listProjects({ userId })
        ]);

        res.status(200).json({
            success: true,
            projectVersions,
            projects
        });
    } catch (error) {
        next(error);
    }
}

async function getProjectUsers(req, res, next) {
    try {
        const users = await listUsers();
        res.status(200).json({
            success: true,
            users
        });
    } catch (error) {
        next(error);
    }
}

async function createProjectUser(req, res, next) {
    try {
        const projectUser = normalizeProjectUserPayload(req.body);
        const result = await saveUser(projectUser);

        res.status(201).json({
            success: true,
            user: result.user,
            users: result.users
        });
    } catch (error) {
        next(error);
    }
}

async function createProjectVersion(req, res, next) {
    try {
        const projectVersion = normalizeProjectVersionPayload(req.body);
        const result = await saveProjectVersion(projectVersion);

        res.status(201).json({
            success: true,
            savedVersion: result.savedVersion,
            projectVersions: result.projectVersions,
            projects: result.projects,
            users: result.users
        });
    } catch (error) {
        next(error);
    }
}

async function removeProjectVersion(req, res, next) {
    try {
        const versionId = typeof req.params?.versionId === "string" ? req.params.versionId.trim() : "";

        if (!versionId) {
            throw createHttpError(400, "L'identifiant de version est obligatoire.");
        }

        const userId = normalizeProjectStoreUserId(req.query?.userId || req.body?.userId);
        const result = await deleteProjectVersion(versionId, { userId });

        res.status(200).json({
            success: true,
            projectVersions: result.projectVersions,
            projects: result.projects,
            users: result.users
        });
    } catch (error) {
        next(error);
    }
}

async function removeProjectRecord(req, res, next) {
    try {
        const projectId = typeof req.params?.projectId === "string" ? req.params.projectId.trim() : "";

        if (!projectId) {
            throw createHttpError(400, "L'identifiant de projet est obligatoire.");
        }

        const userId = normalizeProjectStoreUserId(req.query?.userId || req.body?.userId);
        const result = await deleteProject(projectId, { userId });

        res.status(200).json({
            success: true,
            projectVersions: result.projectVersions,
            projects: result.projects,
            users: result.users
        });
    } catch (error) {
        next(error);
    }
}

async function getProjectVersionFull(req, res, next) {
    try {
        const versionId = typeof req.params?.versionId === "string" ? req.params.versionId.trim() : "";
        if (!versionId) {
            throw createHttpError(400, "Le paramètre versionId est obligatoire.");
        }

        const version = await getProjectVersionById(versionId);
        if (!version) {
            throw createHttpError(404, "Version de projet introuvable.");
        }

        res.status(200).json({ success: true, version });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    createProjectUser,
    getProjectVersions,
    getProjectVersionFull,
    getProjectUsers,
    createProjectVersion,
    removeProjectRecord,
    removeProjectVersion,
    normalizeProjectVersionPayload
};
