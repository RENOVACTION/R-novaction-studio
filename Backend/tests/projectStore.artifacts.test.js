const test = require("node:test");
const assert = require("node:assert/strict");

const { __testables } = require("../services/projectStore");

const {
    attachArtifactsToProjectVersion,
    buildProjectArtifactRecords,
    extractProjectAssets,
    normalizeProjectArtifactRow
} = __testables;

test("extractProjectAssets de-duplicates repeated asset URLs across the snapshot", () => {
    const sharedUrl = "https://example.com/generated-room.png";
    const assets = extractProjectAssets({
        generationResult: { imageUrl: sharedUrl },
        comparisonImage: { imageUrl: sharedUrl },
        generationHistory: [
            { imageUrl: sharedUrl },
            { imageUrl: "https://example.com/history-2.png" }
        ]
    });

    assert.equal(assets.length, 2);
    assert.equal(assets[0].url, sharedUrl);
    assert.equal(assets[1].url, "https://example.com/history-2.png");
});

test("buildProjectArtifactRecords captures normalized metadata for saved versions", () => {
    const artifactRecords = buildProjectArtifactRecords({
        id: "version-1",
        targetRoomKind: "kitchen",
        referencePhoto: {
            dataUrl: "data:image/jpeg;base64,reference-photo",
            width: 1200,
            height: 800,
            orientationLabel: "paysage",
            type: "image/jpeg"
        },
        generationResult: {
            imageUrl: "https://example.com/generated-room.png",
            snapshotId: "snapshot-1",
            roomKind: "kitchen",
            modelIdentifier: "bytedance/seedream-4.5"
        }
    }, {
        projectId: "project-1",
        userId: "user-1",
        versionId: "version-1",
        createdAt: "2026-03-29T00:00:00.000Z",
        updatedAt: "2026-03-29T00:00:00.000Z"
    });

    assert.equal(artifactRecords.length, 2);
    assert.equal(artifactRecords[0].id, "version-1:reference-photo");
    assert.match(artifactRecords[1].id, /^version-1:generation-/);
    assert.deepEqual(artifactRecords[0].metadata, {
        source: "referencePhoto",
        type: "image/jpeg",
        width: 1200,
        height: 800,
        orientationLabel: "paysage"
    });
    assert.deepEqual(artifactRecords[1].metadata, {
        source: "generationResult",
        roomKind: "kitchen",
        snapshotId: "snapshot-1",
        modelIdentifier: "bytedance/seedream-4.5"
    });
});

test("attachArtifactsToProjectVersion and normalizeProjectArtifactRow keep the public artifact shape stable", () => {
    const normalizedArtifact = normalizeProjectArtifactRow({
        id: "version-1:reference-photo",
        project_id: "project-1",
        version_id: "version-1",
        user_id: "user-1",
        kind: "reference",
        label: "Photo de référence",
        url: "data:image/jpeg;base64,reference-photo",
        sort_order: 0,
        metadata_json: JSON.stringify({ source: "referencePhoto" }),
        created_at: "2026-03-29T00:00:00.000Z",
        updated_at: "2026-03-29T00:00:00.000Z"
    });
    const version = attachArtifactsToProjectVersion({ id: "version-1" }, [normalizedArtifact]);

    assert.equal(version.artifacts.length, 1);
    assert.equal(version.artifacts[0].kind, "reference");
    assert.equal(version.artifacts[0].metadata.source, "referencePhoto");
});