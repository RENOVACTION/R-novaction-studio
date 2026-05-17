const axios = require("axios");
const fs = require("fs/promises");
const path = require("path");
const initSqlJs = require("sql.js");

const DATA_DIRECTORY_PATH = path.join(__dirname, "..", "data");
const DB_FILE_PATH = path.join(DATA_DIRECTORY_PATH, "project-store.sqlite");
const LEGACY_DATA_FILE_PATH = path.join(DATA_DIRECTORY_PATH, "project-versions.json");
const MAX_PROJECT_VERSIONS = 50;
const MAX_PROJECT_LIBRARY = 24;
const DEFAULT_LOCAL_USER_ID = "user:local-studio";
const DEFAULT_LOCAL_USER_NAME = "Atelier local";
const DEFAULT_PROJECT_STORE_DRIVER = "local";

const CREATE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    email TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_active_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'user:local-studio',
    project_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS project_versions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    user_id TEXT NOT NULL DEFAULT 'user:local-studio',
    project_name TEXT NOT NULL,
    target_room_kind TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    workflow_id TEXT DEFAULT '',
    has_generation_result INTEGER NOT NULL DEFAULT 0,
    has_reference_photo INTEGER NOT NULL DEFAULT 0,
    payload_json TEXT NOT NULL,
    FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS project_artifacts (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    version_id TEXT NOT NULL,
    user_id TEXT NOT NULL DEFAULT 'user:local-studio',
    kind TEXT NOT NULL,
    label TEXT NOT NULL,
    url TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY(version_id) REFERENCES project_versions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_users_last_active_at ON users(last_active_at DESC);
CREATE INDEX IF NOT EXISTS idx_project_versions_project_id ON project_versions(project_id);
CREATE INDEX IF NOT EXISTS idx_project_versions_created_at ON project_versions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_project_versions_project_name ON project_versions(project_name);
CREATE INDEX IF NOT EXISTS idx_project_artifacts_project_id ON project_artifacts(project_id, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_project_artifacts_version_id ON project_artifacts(version_id, sort_order ASC);
`;

let sqlModulePromise = null;
let databasePromise = null;

function buildProjectId(projectVersion, userId = DEFAULT_LOCAL_USER_ID) {
    if (typeof projectVersion?.projectId === "string" && projectVersion.projectId.trim()) {
        return projectVersion.projectId.trim();
    }

    const rawName = String(projectVersion?.projectName || "Projet Rénovaction Studio").trim().toLowerCase();
    const normalizedName = rawName
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "projet-renovaction-studio";

    return `project:${userId}:${normalizedName}`;
}

function normalizeUserId(userId) {
    return typeof userId === "string" && userId.trim() ? userId.trim() : DEFAULT_LOCAL_USER_ID;
}

function buildUserId(profile) {
    if (typeof profile?.id === "string" && profile.id.trim()) {
        return profile.id.trim();
    }

    const source = String(profile?.email || profile?.displayName || profile?.name || DEFAULT_LOCAL_USER_NAME)
        .trim()
        .toLowerCase();
    const normalizedSource = source
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "atelier-local";

    return `user:${normalizedSource}:${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeUserRow(row) {
    return {
        id: String(row?.id || DEFAULT_LOCAL_USER_ID),
        displayName: String(row?.display_name || DEFAULT_LOCAL_USER_NAME),
        email: String(row?.email || ""),
        createdAt: String(row?.created_at || ""),
        updatedAt: String(row?.updated_at || ""),
        lastActiveAt: String(row?.last_active_at || "")
    };
}

function extractProjectAssets(projectVersion) {
    const assetEntries = [
        projectVersion?.referencePhoto?.dataUrl
            ? { id: "reference-photo", label: "Photo de référence", kind: "reference", url: projectVersion.referencePhoto.dataUrl }
            : null,
        projectVersion?.submissionAfterPhoto?.dataUrl
            ? { id: "after-photo", label: "Photo chantier", kind: "site", url: projectVersion.submissionAfterPhoto.dataUrl }
            : null,
        projectVersion?.generationResult?.imageUrl
            ? { id: `generation-${projectVersion.generationResult.imageUrl.slice(-18)}`, label: "Rendu généré", kind: "generated", url: projectVersion.generationResult.imageUrl }
            : null,
        projectVersion?.editBaseImage?.imageUrl
            ? { id: `edit-base-${projectVersion.editBaseImage.imageUrl.slice(-18)}`, label: "Base de retouche", kind: "base", url: projectVersion.editBaseImage.imageUrl }
            : null,
        projectVersion?.comparisonImage?.imageUrl
            ? { id: `comparison-${projectVersion.comparisonImage.imageUrl.slice(-18)}`, label: "Comparaison", kind: "comparison", url: projectVersion.comparisonImage.imageUrl }
            : null,
        projectVersion?.precisionSession?.productReferenceImage?.dataUrl
            ? { id: "product-reference", label: "Référence produit", kind: "product", url: projectVersion.precisionSession.productReferenceImage.dataUrl }
            : null,
        projectVersion?.precisionSession?.roomInspirationImage?.dataUrl
            ? { id: "room-inspiration", label: "Photo modèle", kind: "inspiration", url: projectVersion.precisionSession.roomInspirationImage.dataUrl }
            : null,
        ...(Array.isArray(projectVersion?.generationHistory)
            ? projectVersion.generationHistory.map((entry, index) => {
                const assetUrl = typeof entry?.imageUrl === "string" && entry.imageUrl.trim()
                    ? entry.imageUrl.trim()
                    : (typeof entry?.dataUrl === "string" && entry.dataUrl.trim() ? entry.dataUrl.trim() : "");

                if (!assetUrl) {
                    return null;
                }

                return {
                    id: `history-${index}-${assetUrl.slice(-18)}`,
                    label: entry?.label || `Version ${index + 1}`,
                    kind: "history",
                    url: assetUrl
                };
            })
            : [])
    ].filter(Boolean);

    const seenUrls = new Set();
    return assetEntries.filter((entry) => {
        if (!entry?.url || seenUrls.has(entry.url)) {
            return false;
        }

        seenUrls.add(entry.url);
        return true;
    });
}

function buildProjectArtifactMetadata(projectVersion, assetEntry) {
    if (!projectVersion || !assetEntry) {
        return {};
    }

    if (assetEntry.id === "reference-photo") {
        return {
            source: "referencePhoto",
            type: String(projectVersion.referencePhoto?.type || ""),
            width: Number(projectVersion.referencePhoto?.width || 0) || null,
            height: Number(projectVersion.referencePhoto?.height || 0) || null,
            orientationLabel: String(projectVersion.referencePhoto?.orientationLabel || "")
        };
    }

    if (assetEntry.id === "after-photo") {
        return {
            source: "submissionAfterPhoto",
            type: String(projectVersion.submissionAfterPhoto?.type || ""),
            width: Number(projectVersion.submissionAfterPhoto?.width || 0) || null,
            height: Number(projectVersion.submissionAfterPhoto?.height || 0) || null,
            orientationLabel: String(projectVersion.submissionAfterPhoto?.orientationLabel || "")
        };
    }

    if (assetEntry.kind === "generated") {
        return {
            source: "generationResult",
            roomKind: String(projectVersion.generationResult?.roomKind || projectVersion.targetRoomKind || ""),
            snapshotId: String(projectVersion.generationResult?.snapshotId || ""),
            modelIdentifier: String(projectVersion.generationResult?.modelIdentifier || "")
        };
    }

    if (assetEntry.kind === "base") {
        return {
            source: "editBaseImage",
            snapshotId: String(projectVersion.editBaseImage?.snapshotId || "")
        };
    }

    if (assetEntry.kind === "comparison") {
        return {
            source: "comparisonImage",
            snapshotId: String(projectVersion.comparisonImage?.snapshotId || "")
        };
    }

    if (assetEntry.id === "product-reference") {
        return {
            source: "precisionSession.productReferenceImage",
            type: String(projectVersion.precisionSession?.productReferenceImage?.type || "")
        };
    }

    if (assetEntry.id === "room-inspiration") {
        return {
            source: "precisionSession.roomInspirationImage",
            type: String(projectVersion.precisionSession?.roomInspirationImage?.type || "")
        };
    }

    if (assetEntry.kind === "history") {
        const matchingEntry = Array.isArray(projectVersion.generationHistory)
            ? projectVersion.generationHistory.find((entry) => {
                const assetUrl = typeof entry?.imageUrl === "string" && entry.imageUrl.trim()
                    ? entry.imageUrl.trim()
                    : (typeof entry?.dataUrl === "string" && entry.dataUrl.trim() ? entry.dataUrl.trim() : "");

                return assetUrl === assetEntry.url;
            })
            : null;

        return {
            source: "generationHistory",
            snapshotId: String(matchingEntry?.snapshotId || ""),
            mode: String(matchingEntry?.mode || "")
        };
    }

    return {};
}

function buildProjectArtifactRecords(projectVersion, { projectId, userId, versionId, createdAt, updatedAt } = {}) {
    return extractProjectAssets(projectVersion).map((assetEntry, index) => ({
        id: `${versionId}:${assetEntry.id}`,
        projectId,
        versionId,
        userId,
        kind: String(assetEntry.kind || "asset"),
        label: String(assetEntry.label || assetEntry.kind || "Fichier"),
        url: String(assetEntry.url || ""),
        sortOrder: index,
        createdAt,
        updatedAt,
        metadata: buildProjectArtifactMetadata(projectVersion, assetEntry)
    })).filter((entry) => entry.projectId && entry.versionId && entry.url);
}

function normalizeProjectArtifactRow(row) {
    let metadata = {};

    try {
        metadata = row?.metadata_json ? JSON.parse(row.metadata_json) : {};
    } catch {
        metadata = {};
    }

    return {
        id: String(row?.id || ""),
        projectId: String(row?.project_id || row?.projectId || ""),
        versionId: String(row?.version_id || row?.versionId || ""),
        userId: String(row?.user_id || row?.userId || DEFAULT_LOCAL_USER_ID),
        kind: String(row?.kind || "asset"),
        label: String(row?.label || "Fichier"),
        url: String(row?.url || ""),
        sortOrder: Number(row?.sort_order ?? row?.sortOrder ?? 0) || 0,
        createdAt: String(row?.created_at || row?.createdAt || ""),
        updatedAt: String(row?.updated_at || row?.updatedAt || ""),
        metadata
    };
}

const DATA_URL_PATTERN = /^data:[^;]*;base64,/;

function isHeavyValue(value) {
    return typeof value === "string" && value.length > 2000 && DATA_URL_PATTERN.test(value);
}

function stripHeavyPayloadFields(payload) {
    if (!payload || typeof payload !== "object") {
        return payload;
    }

    const stripped = { ...payload };

    const imageObjectKeys = [
        "referencePhoto", "submissionAfterPhoto", "generationResult",
        "editBaseImage", "photoEditBaseImage", "comparisonImage",
        "productReferenceImage", "roomInspirationImage", "inpaintMask"
    ];

    for (const key of imageObjectKeys) {
        if (stripped[key] && typeof stripped[key] === "object") {
            const obj = { ...stripped[key] };
            for (const prop of Object.keys(obj)) {
                if (isHeavyValue(obj[prop])) {
                    obj[prop] = "__stripped__";
                }
            }
            stripped[key] = obj;
        }
    }

    if (Array.isArray(stripped.generationHistory)) {
        stripped.generationHistory = stripped.generationHistory.map((entry) => {
            if (!entry || typeof entry !== "object") return entry;
            const copy = { ...entry };
            for (const prop of Object.keys(copy)) {
                if (isHeavyValue(copy[prop])) {
                    copy[prop] = "__stripped__";
                }
            }
            return copy;
        });
    }

    if (stripped.precisionSession && typeof stripped.precisionSession === "object") {
        const ps = { ...stripped.precisionSession };
        for (const key of Object.keys(ps)) {
            if (ps[key] && typeof ps[key] === "object" && !Array.isArray(ps[key])) {
                const inner = { ...ps[key] };
                for (const prop of Object.keys(inner)) {
                    if (isHeavyValue(inner[prop])) {
                        inner[prop] = "__stripped__";
                    }
                }
                ps[key] = inner;
            }
        }
        stripped.precisionSession = ps;
    }

    if (stripped.plan && typeof stripped.plan === "object") {
        const planCopy = { ...stripped.plan };
        if (isHeavyValue(planCopy.planner3DSnapshot)) {
            planCopy.planner3DSnapshot = "__stripped__";
        }
        if (planCopy.multiViewSnapshots && typeof planCopy.multiViewSnapshots === "object") {
            const mvCopy = { ...planCopy.multiViewSnapshots };
            for (const key of Object.keys(mvCopy)) {
                if (isHeavyValue(mvCopy[key])) {
                    mvCopy[key] = "__stripped__";
                }
            }
            planCopy.multiViewSnapshots = mvCopy;
        }
        stripped.plan = planCopy;
    }

    return stripped;
}

function attachArtifactsToProjectVersion(projectVersion, artifacts = []) {
    if (!projectVersion || typeof projectVersion !== "object") {
        return projectVersion;
    }

    return {
        ...projectVersion,
        artifacts: Array.isArray(artifacts) ? artifacts : []
    };
}

function buildProjectSummary({
    id = "",
    userId = DEFAULT_LOCAL_USER_ID,
    projectName = "Projet Rénovaction Studio",
    createdAt = "",
    updatedAt = "",
    versionCount = 0,
    latestVersionId = "",
    latestVersion = null
}) {
    const projectAssets = Array.isArray(latestVersion?.artifacts) && latestVersion.artifacts.length > 0
        ? latestVersion.artifacts
        : (latestVersion ? extractProjectAssets(latestVersion) : []);

    return {
        id: String(id || ""),
        userId: normalizeUserId(userId),
        projectName: String(projectName || "Projet Rénovaction Studio"),
        createdAt: String(createdAt || ""),
        updatedAt: String(updatedAt || ""),
        versionCount: Number(versionCount || 0),
        latestVersionId: String(latestVersionId || ""),
        targetRoomKind: latestVersion?.targetRoomKind === "bathroom" ? "bathroom" : "kitchen",
        coverImageUrl: projectAssets[0]?.url || "",
        assetCount: projectAssets.length,
        assetPreviews: projectAssets.slice(0, 4),
        latestVersion
    };
}

function buildProjectSummaryFromRow(row) {
    let latestVersion = null;

    try {
        latestVersion = row?.latest_payload_json ? JSON.parse(row.latest_payload_json) : null;
    } catch {
        latestVersion = null;
    }

    return buildProjectSummary({
        id: row?.id,
        userId: row?.user_id,
        projectName: row?.project_name,
        createdAt: row?.created_at,
        updatedAt: row?.updated_at,
        versionCount: row?.version_count,
        latestVersionId: row?.latest_version_id,
        latestVersion
    });
}

function serializeProjectVersionPayload(projectVersion, { userId, projectId, updatedAt }) {
    return {
        ...projectVersion,
        userId,
        projectId,
        updatedAt
    };
}

function parseStoredProjectVersionPayload(value) {
    if (!value) {
        return null;
    }

    if (typeof value === "string") {
        try {
            return JSON.parse(value);
        } catch {
            return null;
        }
    }

    return typeof value === "object" ? value : null;
}

function sortUsersForDisplay(users = []) {
    return [...users].sort((left, right) => {
        if (left?.id === DEFAULT_LOCAL_USER_ID) {
            return -1;
        }

        if (right?.id === DEFAULT_LOCAL_USER_ID) {
            return 1;
        }

        return String(right?.lastActiveAt || "").localeCompare(String(left?.lastActiveAt || ""));
    });
}

function normalizeProjectStoreDriver(value) {
    return String(value || "").trim().toLowerCase() === "supabase" ? "supabase" : DEFAULT_PROJECT_STORE_DRIVER;
}

function getProjectStoreDriver() {
    return normalizeProjectStoreDriver(process.env.PROJECT_STORE_DRIVER);
}

function hasSupabaseProjectStoreConfig() {
    return Boolean(String(process.env.SUPABASE_URL || "").trim() && String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim());
}

function shouldUseSupabaseProjectStore() {
    return getProjectStoreDriver() === "supabase" && hasSupabaseProjectStoreConfig();
}

function getSupabaseRestBaseUrl() {
    return `${String(process.env.SUPABASE_URL || "").trim().replace(/\/$/, "")}/rest/v1`;
}

function getSupabaseTableName(kind) {
    if (kind === "users") {
        return String(process.env.SUPABASE_PROJECT_USERS_TABLE || "users").trim() || "users";
    }

    if (kind === "projects") {
        return String(process.env.SUPABASE_PROJECTS_TABLE || "projects").trim() || "projects";
    }

    return String(process.env.SUPABASE_PROJECT_VERSIONS_TABLE || "project_versions").trim() || "project_versions";
}

async function supabaseRequest(method, tableName, { params, data, headers } = {}) {
    const apiKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

    return axios({
        method,
        url: `${getSupabaseRestBaseUrl()}/${tableName}`,
        params,
        data,
        headers: {
            apikey: apiKey,
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            ...headers
        },
        timeout: 20000
    });
}

async function upsertSupabaseRow(tableName, row) {
    const response = await supabaseRequest("post", tableName, {
        data: row,
        headers: {
            Prefer: "resolution=merge-duplicates,return=representation"
        }
    });

    return Array.isArray(response.data) ? response.data[0] || null : response.data;
}

async function listUsersFromSupabase() {
    const response = await supabaseRequest("get", getSupabaseTableName("users"), {
        params: {
            select: "id,display_name,email,created_at,updated_at,last_active_at",
            order: "last_active_at.desc",
            limit: MAX_PROJECT_LIBRARY
        }
    });

    return sortUsersForDisplay((Array.isArray(response.data) ? response.data : []).map(normalizeUserRow));
}

async function saveUserToSupabase(profile) {
    const now = new Date().toISOString();
    const displayName = String(profile?.displayName || profile?.name || DEFAULT_LOCAL_USER_NAME).trim() || DEFAULT_LOCAL_USER_NAME;
    const email = String(profile?.email || "").trim();
    const userId = buildUserId(profile);
    const payload = {
        id: userId,
        display_name: displayName,
        email,
        created_at: String(profile?.createdAt || now),
        updated_at: now,
        last_active_at: String(profile?.lastActiveAt || now)
    };

    const savedRow = await upsertSupabaseRow(getSupabaseTableName("users"), payload);

    return {
        user: normalizeUserRow(savedRow || payload),
        users: await listUsersFromSupabase()
    };
}

async function listProjectVersionsFromSupabase(options = {}) {
    const userId = typeof options.userId === "string" && options.userId.trim() ? options.userId.trim() : "";
    const projectId = typeof options.projectId === "string" && options.projectId.trim() ? options.projectId.trim() : "";
    const response = await supabaseRequest("get", getSupabaseTableName("project_versions"), {
        params: {
            select: "id,user_id,project_id,project_name,target_room_kind,created_at,updated_at,has_generation_result,has_reference_photo,workflow_id",
            order: "created_at.desc",
            limit: MAX_PROJECT_VERSIONS,
            ...(userId ? { user_id: `eq.${userId}` } : {})
        }
    });

    return (Array.isArray(response.data) ? response.data : [])
        .filter((row) => !projectId || String(row?.project_id || "") === projectId)
        .map((row) => ({
            id: String(row?.id || ""),
            userId: String(row?.user_id || ""),
            projectId: String(row?.project_id || ""),
            projectName: String(row?.project_name || "Projet Rénovaction Studio"),
            targetRoomKind: row?.target_room_kind === "bathroom" ? "bathroom" : "kitchen",
            createdAt: String(row?.created_at || ""),
            updatedAt: String(row?.updated_at || ""),
            hasGenerationResult: Boolean(row?.has_generation_result),
            hasReferencePhoto: Boolean(row?.has_reference_photo),
            generationResult: row?.has_generation_result ? { imageUrl: "__deferred__" } : null,
            referencePhoto: row?.has_reference_photo ? { dataUrl: "__deferred__" } : null,
            _lightweight: true,
            artifacts: []
        }));
}

async function listProjectsFromSupabase(options = {}) {
    const userId = typeof options.userId === "string" && options.userId.trim() ? options.userId.trim() : "";
    const [projectsResponse, projectVersions] = await Promise.all([
        supabaseRequest("get", getSupabaseTableName("projects"), {
            params: {
                select: "id,user_id,project_name,created_at,updated_at",
                order: "updated_at.desc",
                limit: MAX_PROJECT_LIBRARY,
                ...(userId ? { user_id: `eq.${userId}` } : {})
            }
        }),
        listProjectVersionsFromSupabase({ userId })
    ]);

    const versionsByProjectId = projectVersions.reduce((accumulator, version) => {
        const projectId = String(version?.projectId || "").trim();

        if (!projectId) {
            return accumulator;
        }

        if (!accumulator.has(projectId)) {
            accumulator.set(projectId, []);
        }

        accumulator.get(projectId).push(version);
        return accumulator;
    }, new Map());

    return (Array.isArray(projectsResponse.data) ? projectsResponse.data : []).map((projectRow) => {
        const versions = versionsByProjectId.get(String(projectRow?.id || "")) || [];
        const latestVersion = versions[0] || null;

        return buildProjectSummary({
            id: projectRow?.id,
            userId: projectRow?.user_id,
            projectName: projectRow?.project_name,
            createdAt: projectRow?.created_at,
            updatedAt: projectRow?.updated_at,
            versionCount: versions.length,
            latestVersionId: latestVersion?.id || "",
            latestVersion
        });
    });
}

async function saveProjectVersionToSupabase(projectVersion) {
    const userId = normalizeUserId(projectVersion?.userId);
    const projectId = buildProjectId(projectVersion, userId);
    const projectName = String(projectVersion?.projectName || "Projet Rénovaction Studio").trim() || "Projet Rénovaction Studio";
    const createdAt = String(projectVersion?.createdAt || new Date().toISOString()).trim();
    const updatedAt = new Date().toISOString();
    const workflowId = String(projectVersion?.generationResult?.generationExperience?.workflow?.id || projectVersion?.generationResult?.mode || "").trim();
    const hasGenerationResult = Boolean(projectVersion?.generationResult?.imageUrl);
    const hasReferencePhoto = Boolean(projectVersion?.referencePhoto?.dataUrl);

    await saveUserToSupabase({
        id: userId,
        displayName: projectVersion?.userDisplayName || DEFAULT_LOCAL_USER_NAME,
        email: projectVersion?.userEmail || "",
        createdAt,
        lastActiveAt: updatedAt
    });

    await upsertSupabaseRow(getSupabaseTableName("projects"), {
        id: projectId,
        user_id: userId,
        project_name: projectName,
        created_at: createdAt,
        updated_at: updatedAt
    });

    await upsertSupabaseRow(getSupabaseTableName("project_versions"), {
        id: projectVersion.id,
        project_id: projectId,
        user_id: userId,
        project_name: projectName,
        target_room_kind: projectVersion?.targetRoomKind === "bathroom" ? "bathroom" : "kitchen",
        created_at: createdAt,
        updated_at: updatedAt,
        workflow_id: workflowId,
        has_generation_result: hasGenerationResult,
        has_reference_photo: hasReferencePhoto,
        payload_json: serializeProjectVersionPayload(projectVersion, { userId, projectId, updatedAt })
    });

    return {
        savedVersion: attachArtifactsToProjectVersion({
            ...projectVersion,
            userId,
            projectId
        }, extractProjectAssets(projectVersion)),
        projectVersions: await listProjectVersionsFromSupabase({ userId }),
        projects: await listProjectsFromSupabase({ userId }),
        users: await listUsersFromSupabase()
    };
}

async function ensureDataDirectoryExists() {
    await fs.mkdir(DATA_DIRECTORY_PATH, { recursive: true });
}

async function getSqlModule() {
    if (!sqlModulePromise) {
        sqlModulePromise = initSqlJs({});
    }

    return sqlModulePromise;
}

async function persistDatabase(db) {
    await ensureDataDirectoryExists();
    const serializedDatabase = db.export();
    await fs.writeFile(DB_FILE_PATH, Buffer.from(serializedDatabase));
}

function selectRows(db, sql, params = {}) {
    const statement = db.prepare(sql, params);
    const rows = [];

    while (statement.step()) {
        rows.push(statement.getAsObject());
    }

    statement.free();
    return rows;
}

function ensureColumnExists(db, tableName, columnName, columnDefinition) {
    const existingColumns = selectRows(db, `PRAGMA table_info(${tableName})`);
    const hasColumn = existingColumns.some((column) => String(column?.name || "") === columnName);

    if (!hasColumn) {
        db.run(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDefinition}`);
    }
}

function ensureProjectStoreIndexes(db) {
    db.run("CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id, updated_at DESC)");
    db.run("CREATE INDEX IF NOT EXISTS idx_project_versions_user_id ON project_versions(user_id, created_at DESC)");
    db.run("CREATE INDEX IF NOT EXISTS idx_project_artifacts_user_id ON project_artifacts(user_id, updated_at DESC)");
}

function listProjectArtifactsForVersionIdFromDatabase(db, versionId) {
    if (!versionId) {
        return [];
    }

    return selectRows(
        db,
        `SELECT
            id,
            project_id,
            version_id,
            user_id,
            kind,
            label,
            url,
            sort_order,
            metadata_json,
            created_at,
            updated_at
         FROM project_artifacts
         WHERE version_id = $version_id
         ORDER BY sort_order ASC, created_at ASC`,
        {
            $version_id: String(versionId)
        }
    ).map(normalizeProjectArtifactRow);
}

function listProjectArtifactsForVersionIdsFromDatabase(db, versionIds = []) {
    const normalizedVersionIds = Array.from(new Set(
        (Array.isArray(versionIds) ? versionIds : [])
            .map((versionId) => String(versionId || "").trim())
            .filter(Boolean)
    ));

    if (normalizedVersionIds.length === 0) {
        return new Map();
    }

    const params = normalizedVersionIds.reduce((bindings, versionId, index) => {
        bindings[`$version_id_${index}`] = versionId;
        return bindings;
    }, {});
    const placeholders = normalizedVersionIds.map((_, index) => `$version_id_${index}`).join(", ");
    const rows = selectRows(
        db,
        `SELECT
            id,
            project_id,
            version_id,
            user_id,
            kind,
            label,
            url,
            sort_order,
            metadata_json,
            created_at,
            updated_at
         FROM project_artifacts
         WHERE version_id IN (${placeholders})
         ORDER BY version_id ASC, sort_order ASC, created_at ASC`,
        params
    ).map(normalizeProjectArtifactRow);

    return rows.reduce((artifactMap, artifact) => {
        const currentArtifacts = artifactMap.get(artifact.versionId) || [];
        currentArtifacts.push(artifact);
        artifactMap.set(artifact.versionId, currentArtifacts);
        return artifactMap;
    }, new Map());
}

function replaceProjectArtifactsInDatabase(db, projectVersion, { projectId, userId, createdAt, updatedAt } = {}) {
    const versionId = String(projectVersion?.id || "").trim();

    if (!versionId) {
        return [];
    }

    db.run(
        `DELETE FROM project_artifacts
         WHERE version_id = $version_id`,
        {
            $version_id: versionId
        }
    );

    const artifactRecords = buildProjectArtifactRecords(projectVersion, {
        projectId,
        userId,
        versionId,
        createdAt,
        updatedAt
    });

    artifactRecords.forEach((artifactRecord) => {
        db.run(
            `INSERT INTO project_artifacts (
                id,
                project_id,
                version_id,
                user_id,
                kind,
                label,
                url,
                sort_order,
                metadata_json,
                created_at,
                updated_at
            ) VALUES (
                $id,
                $project_id,
                $version_id,
                $user_id,
                $kind,
                $label,
                $url,
                $sort_order,
                $metadata_json,
                $created_at,
                $updated_at
            )`,
            {
                $id: artifactRecord.id,
                $project_id: artifactRecord.projectId,
                $version_id: artifactRecord.versionId,
                $user_id: artifactRecord.userId,
                $kind: artifactRecord.kind,
                $label: artifactRecord.label,
                $url: artifactRecord.url,
                $sort_order: artifactRecord.sortOrder,
                $metadata_json: JSON.stringify(artifactRecord.metadata || {}),
                $created_at: artifactRecord.createdAt,
                $updated_at: artifactRecord.updatedAt
            }
        );
    });

    return artifactRecords;
}

function upsertUserRecord(db, profile) {
    const now = new Date().toISOString();
    const displayName = String(profile?.displayName || profile?.name || DEFAULT_LOCAL_USER_NAME).trim() || DEFAULT_LOCAL_USER_NAME;
    const email = String(profile?.email || "").trim();
    const userId = buildUserId(profile);
    const createdAt = String(profile?.createdAt || now);
    const updatedAt = now;
    const lastActiveAt = String(profile?.lastActiveAt || now);

    // Merge: if another user with the same email exists under a different ID,
    // reassign all their projects/versions/artifacts to the current userId.
    if (email) {
        const duplicates = selectRows(
            db,
            `SELECT id FROM users WHERE email = $email AND id != $id`,
            { $email: email, $id: userId }
        );

        for (const dup of duplicates) {
            const oldId = dup.id;
            if (oldId === DEFAULT_LOCAL_USER_ID) continue;

            db.run(`UPDATE projects SET user_id = $new WHERE user_id = $old`, { $new: userId, $old: oldId });
            db.run(`UPDATE project_versions SET user_id = $new WHERE user_id = $old`, { $new: userId, $old: oldId });
            db.run(`UPDATE project_artifacts SET user_id = $new WHERE user_id = $old`, { $new: userId, $old: oldId });
            db.run(`DELETE FROM users WHERE id = $old`, { $old: oldId });

            console.log(`[projectStore] Merged duplicate user ${oldId} into ${userId} (email: ${email})`);
        }
    }

    db.run(
        `INSERT INTO users (id, display_name, email, created_at, updated_at, last_active_at)
         VALUES ($id, $display_name, $email, $created_at, $updated_at, $last_active_at)
         ON CONFLICT(id) DO UPDATE SET
            display_name = excluded.display_name,
            email = excluded.email,
            updated_at = excluded.updated_at,
            last_active_at = excluded.last_active_at`,
        {
            $id: userId,
            $display_name: displayName,
            $email: email,
            $created_at: createdAt,
            $updated_at: updatedAt,
            $last_active_at: lastActiveAt
        }
    );

    return {
        id: userId,
        displayName,
        email,
        createdAt,
        updatedAt,
        lastActiveAt
    };
}

function ensureDefaultLocalUser(db) {
    const [existingDefaultUser] = selectRows(db, "SELECT id FROM users WHERE id = $id LIMIT 1", {
        $id: DEFAULT_LOCAL_USER_ID
    });

    if (existingDefaultUser?.id) {
        return;
    }

    upsertUserRecord(db, {
        id: DEFAULT_LOCAL_USER_ID,
        displayName: DEFAULT_LOCAL_USER_NAME,
        email: ""
    });
}

async function readLegacyProjectVersions() {
    try {
        const rawContent = await fs.readFile(LEGACY_DATA_FILE_PATH, "utf8");
        const parsed = JSON.parse(rawContent);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function saveProjectVersionToDatabase(db, projectVersion) {
    const userId = normalizeUserId(projectVersion?.userId);
    const projectId = buildProjectId(projectVersion, userId);
    const projectName = String(projectVersion?.projectName || "Projet Rénovaction Studio").trim() || "Projet Rénovaction Studio";
    const createdAt = String(projectVersion?.createdAt || new Date().toISOString()).trim();
    const updatedAt = new Date().toISOString();
    const workflowId = String(projectVersion?.generationResult?.generationExperience?.workflow?.id || projectVersion?.generationResult?.mode || "").trim();
    const hasGenerationResult = projectVersion?.generationResult?.imageUrl ? 1 : 0;
    const hasReferencePhoto = projectVersion?.referencePhoto?.dataUrl ? 1 : 0;

    upsertUserRecord(db, {
        id: userId,
        displayName: projectVersion?.userDisplayName || DEFAULT_LOCAL_USER_NAME,
        email: projectVersion?.userEmail || "",
        lastActiveAt: updatedAt
    });

    db.run(
        `INSERT INTO projects (id, user_id, project_name, created_at, updated_at)
         VALUES ($id, $user_id, $project_name, $created_at, $updated_at)
         ON CONFLICT(id) DO UPDATE SET
            user_id = excluded.user_id,
            project_name = excluded.project_name,
            updated_at = excluded.updated_at`,
        {
            $id: projectId,
            $user_id: userId,
            $project_name: projectName,
            $created_at: createdAt,
            $updated_at: updatedAt
        }
    );

    db.run(
        `INSERT INTO project_versions (
            id,
            project_id,
            user_id,
            project_name,
            target_room_kind,
            created_at,
            updated_at,
            workflow_id,
            has_generation_result,
            has_reference_photo,
            payload_json
        ) VALUES (
            $id,
            $project_id,
            $user_id,
            $project_name,
            $target_room_kind,
            $created_at,
            $updated_at,
            $workflow_id,
            $has_generation_result,
            $has_reference_photo,
            $payload_json
        )
        ON CONFLICT(id) DO UPDATE SET
            project_id = excluded.project_id,
            user_id = excluded.user_id,
            project_name = excluded.project_name,
            target_room_kind = excluded.target_room_kind,
            updated_at = excluded.updated_at,
            workflow_id = excluded.workflow_id,
            has_generation_result = excluded.has_generation_result,
            has_reference_photo = excluded.has_reference_photo,
            payload_json = excluded.payload_json`,
        {
            $id: projectVersion.id,
            $project_id: projectId,
            $user_id: userId,
            $project_name: projectName,
            $target_room_kind: projectVersion?.targetRoomKind === "bathroom" ? "bathroom" : "kitchen",
            $created_at: createdAt,
            $updated_at: updatedAt,
            $workflow_id: workflowId,
            $has_generation_result: hasGenerationResult,
            $has_reference_photo: hasReferencePhoto,
            $payload_json: JSON.stringify(serializeProjectVersionPayload(projectVersion, { userId, projectId, updatedAt }))
        }
    );

    return replaceProjectArtifactsInDatabase(db, projectVersion, {
        projectId,
        userId,
        createdAt,
        updatedAt
    });
}

async function migrateLegacyJsonDataIfNeeded(db) {
    const [versionCountRow] = selectRows(db, "SELECT COUNT(*) AS version_count FROM project_versions LIMIT 1");
    const versionCount = Number(versionCountRow?.version_count || 0);

    if (versionCount > 0) {
        return;
    }

    const legacyVersions = await readLegacyProjectVersions();

    if (legacyVersions.length === 0) {
        return;
    }

    legacyVersions
        .slice(0, MAX_PROJECT_VERSIONS)
        .forEach((projectVersion) => {
            if (projectVersion && typeof projectVersion === "object" && typeof projectVersion.id === "string" && projectVersion.id.trim()) {
                saveProjectVersionToDatabase(db, projectVersion);
            }
        });

    await persistDatabase(db);
}

async function getDatabase() {
    if (!databasePromise) {
        databasePromise = (async () => {
            await ensureDataDirectoryExists();
            const SQL = await getSqlModule();
            let db = null;

            try {
                const fileBuffer = await fs.readFile(DB_FILE_PATH);
                db = new SQL.Database(fileBuffer);
            } catch {
                db = new SQL.Database();
            }

            db.run("PRAGMA foreign_keys = ON");
            db.run(CREATE_SCHEMA_SQL);
            ensureColumnExists(db, "projects", "user_id", `TEXT NOT NULL DEFAULT '${DEFAULT_LOCAL_USER_ID}'`);
            ensureColumnExists(db, "project_versions", "user_id", `TEXT NOT NULL DEFAULT '${DEFAULT_LOCAL_USER_ID}'`);
            ensureProjectStoreIndexes(db);
            ensureDefaultLocalUser(db);
            await migrateLegacyJsonDataIfNeeded(db);
            await persistDatabase(db);
            return db;
        })();
    }

    return databasePromise;
}

async function listProjectVersions(options = {}) {
    if (shouldUseSupabaseProjectStore()) {
        return listProjectVersionsFromSupabase(options);
    }

    const db = await getDatabase();
    const userId = typeof options.userId === "string" && options.userId.trim() ? options.userId.trim() : "";
    const projectId = typeof options.projectId === "string" && options.projectId.trim() ? options.projectId.trim() : "";
    const rows = selectRows(
        db,
                `SELECT id, project_id, user_id, project_name, target_room_kind,
                created_at, updated_at, workflow_id,
                has_generation_result, has_reference_photo
         FROM project_versions
         WHERE ($user_id = '' OR user_id = $user_id)
           AND ($project_id = '' OR project_id = $project_id)
         ORDER BY created_at DESC
         LIMIT $limit`,
        {
            $user_id: userId,
            $project_id: projectId,
            $limit: MAX_PROJECT_VERSIONS
        }
    );

    return rows.map((row) => ({
        id: String(row?.id || ""),
        projectId: String(row?.project_id || ""),
        userId: String(row?.user_id || DEFAULT_LOCAL_USER_ID),
        projectName: String(row?.project_name || "Projet Rénovaction Studio"),
        targetRoomKind: String(row?.target_room_kind || "kitchen"),
        createdAt: String(row?.created_at || ""),
        updatedAt: String(row?.updated_at || ""),
        workflowId: String(row?.workflow_id || ""),
        hasGenerationResult: Boolean(row?.has_generation_result),
        hasReferencePhoto: Boolean(row?.has_reference_photo),
        _lightweight: true
    }));
}

async function getProjectVersionByIdFromSupabase(versionId) {
    const response = await supabaseRequest("get", getSupabaseTableName("project_versions"), {
        params: {
            select: "payload_json",
            id: `eq.${versionId}`,
            limit: 1
        }
    });

    const rows = Array.isArray(response.data) ? response.data : [];

    if (rows.length === 0) {
        return null;
    }

    const payload = parseStoredProjectVersionPayload(rows[0]?.payload_json);

    if (!payload) {
        return null;
    }

    return attachArtifactsToProjectVersion(payload, extractProjectAssets(payload));
}

async function getProjectVersionById(versionId) {
    if (shouldUseSupabaseProjectStore()) {
        return getProjectVersionByIdFromSupabase(versionId);
    }

    const db = await getDatabase();
    const rows = selectRows(
        db,
        `SELECT id, payload_json FROM project_versions WHERE id = $id LIMIT 1`,
        { $id: versionId }
    );

    if (rows.length === 0) {
        return null;
    }

    const row = rows[0];
    try {
        const payload = JSON.parse(row.payload_json);
        const artifactMap = listProjectArtifactsForVersionIdsFromDatabase(db, [row.id]);
        return attachArtifactsToProjectVersion(payload, artifactMap.get(row.id) || []);
    } catch {
        return null;
    }
}

async function listUsers() {
    if (shouldUseSupabaseProjectStore()) {
        return listUsersFromSupabase();
    }

    const db = await getDatabase();
    const rows = selectRows(
        db,
        `SELECT id, display_name, email, created_at, updated_at, last_active_at
         FROM users
         ORDER BY CASE WHEN id = $default_user_id THEN 0 ELSE 1 END, last_active_at DESC`,
        {
            $default_user_id: DEFAULT_LOCAL_USER_ID
        }
    );

    return rows.map(normalizeUserRow);
}

async function saveUser(profile) {
    if (shouldUseSupabaseProjectStore()) {
        return saveUserToSupabase(profile);
    }

    const db = await getDatabase();
    const normalizedProfile = upsertUserRecord(db, profile);
    await persistDatabase(db);

    return {
        user: normalizedProfile,
        users: await listUsers()
    };
}

async function listProjects(options = {}) {
    if (shouldUseSupabaseProjectStore()) {
        return listProjectsFromSupabase(options);
    }

    const db = await getDatabase();
    const userId = typeof options.userId === "string" && options.userId.trim() ? options.userId.trim() : "";
    const rows = selectRows(
        db,
        `SELECT
            p.id,
            p.user_id,
            p.project_name,
            p.created_at,
            p.updated_at,
            (
                SELECT pv.id
                FROM project_versions pv
                WHERE pv.project_id = p.id
                ORDER BY pv.created_at DESC
                LIMIT 1
            ) AS latest_version_id,
            (
                SELECT pv.target_room_kind
                FROM project_versions pv
                WHERE pv.project_id = p.id
                ORDER BY pv.created_at DESC
                LIMIT 1
            ) AS latest_target_room_kind,
            (
                SELECT pv.has_generation_result
                FROM project_versions pv
                WHERE pv.project_id = p.id
                ORDER BY pv.created_at DESC
                LIMIT 1
            ) AS latest_has_generation_result,
            (
                SELECT COUNT(*)
                FROM project_versions pv
                WHERE pv.project_id = p.id
            ) AS version_count
         FROM projects p
         WHERE ($user_id = '' OR p.user_id = $user_id)
         ORDER BY p.updated_at DESC
         LIMIT $limit`,
        {
            $user_id: userId,
            $limit: MAX_PROJECT_LIBRARY
        }
    );
    const latestArtifactMap = listProjectArtifactsForVersionIdsFromDatabase(
        db,
        rows.map((row) => row?.latest_version_id)
    );

    return rows.map((row) => {
        const latestVersionId = String(row?.latest_version_id || "");
        const artifacts = latestArtifactMap.get(latestVersionId) || [];
        const roomKind = String(row?.latest_target_room_kind || "kitchen");

        return buildProjectSummary({
            id: row?.id,
            userId: row?.user_id,
            projectName: row?.project_name,
            createdAt: row?.created_at,
            updatedAt: row?.updated_at,
            versionCount: row?.version_count,
            latestVersionId,
            latestVersion: {
                id: latestVersionId,
                projectId: String(row?.id || ""),
                userId: String(row?.user_id || DEFAULT_LOCAL_USER_ID),
                projectName: String(row?.project_name || ""),
                targetRoomKind: roomKind,
                hasGenerationResult: Boolean(row?.latest_has_generation_result),
                artifacts,
                _lightweight: true
            }
        });
    });
}

async function saveProjectVersion(projectVersion) {
    if (shouldUseSupabaseProjectStore()) {
        return saveProjectVersionToSupabase(projectVersion);
    }

    const db = await getDatabase();
    const userId = normalizeUserId(projectVersion?.userId);

    const artifactRecords = saveProjectVersionToDatabase(db, projectVersion);
    await persistDatabase(db);

    return {
        savedVersion: attachArtifactsToProjectVersion({
            ...projectVersion,
            userId,
            projectId: buildProjectId(projectVersion, userId)
        }, artifactRecords),
        projectVersions: await listProjectVersions({ userId }),
        projects: await listProjects({ userId }),
        users: await listUsers()
    };
}

async function deleteProjectVersionFromSupabase(versionId, options = {}) {
    const normalizedVersionId = String(versionId || "").trim();
    const userId = typeof options.userId === "string" && options.userId.trim() ? options.userId.trim() : "";

    if (!normalizedVersionId) {
        throw new Error("Identifiant de version manquant.");
    }

    const existingRowsResponse = await supabaseRequest("get", getSupabaseTableName("project_versions"), {
        params: {
            select: "id,project_id,user_id",
            id: `eq.${normalizedVersionId}`,
            limit: 1
        }
    });
    const existingRow = Array.isArray(existingRowsResponse.data) ? existingRowsResponse.data[0] || null : null;

    if (!existingRow || (userId && String(existingRow.user_id || "") !== userId)) {
        return {
            projectVersions: await listProjectVersions({ userId }),
            projects: await listProjects({ userId }),
            users: await listUsers()
        };
    }

    await supabaseRequest("delete", getSupabaseTableName("project_versions"), {
        params: {
            id: `eq.${normalizedVersionId}`
        }
    });

    const remainingRowsResponse = await supabaseRequest("get", getSupabaseTableName("project_versions"), {
        params: {
            select: "id",
            project_id: `eq.${existingRow.project_id}`,
            limit: 1
        }
    });
    const hasRemainingVersions = Array.isArray(remainingRowsResponse.data) && remainingRowsResponse.data.length > 0;

    if (!hasRemainingVersions) {
        await supabaseRequest("delete", getSupabaseTableName("projects"), {
            params: {
                id: `eq.${existingRow.project_id}`
            }
        });
    }

    return {
        projectVersions: await listProjectVersions({ userId }),
        projects: await listProjects({ userId }),
        users: await listUsers()
    };
}

async function deleteProjectFromSupabase(projectId, options = {}) {
    const normalizedProjectId = String(projectId || "").trim();
    const userId = typeof options.userId === "string" && options.userId.trim() ? options.userId.trim() : "";

    if (!normalizedProjectId) {
        throw new Error("Identifiant de projet manquant.");
    }

    await supabaseRequest("delete", getSupabaseTableName("project_versions"), {
        params: {
            project_id: `eq.${normalizedProjectId}`
        }
    });
    await supabaseRequest("delete", getSupabaseTableName("projects"), {
        params: {
            id: `eq.${normalizedProjectId}`
        }
    });

    return {
        projectVersions: await listProjectVersions({ userId }),
        projects: await listProjects({ userId }),
        users: await listUsers()
    };
}

async function deleteProjectVersion(versionId, options = {}) {
    if (shouldUseSupabaseProjectStore()) {
        return deleteProjectVersionFromSupabase(versionId, options);
    }

    const normalizedVersionId = String(versionId || "").trim();
    const userId = typeof options.userId === "string" && options.userId.trim() ? options.userId.trim() : "";

    if (!normalizedVersionId) {
        throw new Error("Identifiant de version manquant.");
    }

    const db = await getDatabase();
    const [existingRow] = selectRows(
        db,
        `SELECT id, project_id, user_id
         FROM project_versions
         WHERE id = $id
         LIMIT 1`,
        {
            $id: normalizedVersionId
        }
    );

    if (existingRow && (!userId || String(existingRow.user_id || "") === userId)) {
        db.run(
            `DELETE FROM project_artifacts
             WHERE version_id = $version_id`,
            {
                $version_id: normalizedVersionId
            }
        );

        db.run(
            `DELETE FROM project_versions
             WHERE id = $id`,
            {
                $id: normalizedVersionId
            }
        );

        const [remainingRow] = selectRows(
            db,
            `SELECT COUNT(*) AS version_count
             FROM project_versions
             WHERE project_id = $project_id`,
            {
                $project_id: String(existingRow.project_id || "")
            }
        );

        if (Number(remainingRow?.version_count || 0) === 0) {
            db.run(
                `DELETE FROM projects
                 WHERE id = $project_id`,
                {
                    $project_id: String(existingRow.project_id || "")
                }
            );
        }

        await persistDatabase(db);
    }

    return {
        projectVersions: await listProjectVersions({ userId }),
        projects: await listProjects({ userId }),
        users: await listUsers()
    };
}

async function deleteProject(projectId, options = {}) {
    if (shouldUseSupabaseProjectStore()) {
        return deleteProjectFromSupabase(projectId, options);
    }

    const normalizedProjectId = String(projectId || "").trim();
    const userId = typeof options.userId === "string" && options.userId.trim() ? options.userId.trim() : "";

    if (!normalizedProjectId) {
        throw new Error("Identifiant de projet manquant.");
    }

    const db = await getDatabase();
    db.run(
        `DELETE FROM project_artifacts
         WHERE project_id = $project_id
           AND ($user_id = '' OR user_id = $user_id)`,
        {
            $project_id: normalizedProjectId,
            $user_id: userId
        }
    );
    db.run(
        `DELETE FROM project_versions
         WHERE project_id = $project_id
           AND ($user_id = '' OR user_id = $user_id)`,
        {
            $project_id: normalizedProjectId,
            $user_id: userId
        }
    );
    db.run(
        `DELETE FROM projects
         WHERE id = $project_id
           AND ($user_id = '' OR user_id = $user_id)`,
        {
            $project_id: normalizedProjectId,
            $user_id: userId
        }
    );
    await persistDatabase(db);

    return {
        projectVersions: await listProjectVersions({ userId }),
        projects: await listProjects({ userId }),
        users: await listUsers()
    };
}

module.exports = {
    DEFAULT_LOCAL_USER_ID,
    deleteProject,
    deleteProjectVersion,
    getProjectVersionById,
    listProjects,
    listUsers,
    listProjectVersions,
    saveProjectVersion,
    saveUser,
    __testables: {
        attachArtifactsToProjectVersion,
        buildProjectArtifactRecords,
        extractProjectAssets,
        normalizeProjectArtifactRow
    }
};
