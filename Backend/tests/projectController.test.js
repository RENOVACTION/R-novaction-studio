const test = require("node:test");
const assert = require("node:assert/strict");

const { normalizeProjectVersionPayload } = require("../controllers/projectController");

test("normalizeProjectVersionPayload preserves estimate-driving snapshot fields", () => {
    const payload = {
        projectName: "Projet test",
        cabinetMeasurements: {
            kitchen: {
                useManual: true,
                wallMountedLowerLinearFeet: "12"
            }
        },
        contractorPricingDraftsByRoom: {
            kitchen: {
                overridesByKey: {
                    cabinets: { low: 1000, high: 1200 }
                },
                isConfirmed: true
            }
        },
        roomDimensionsByRoom: {
            kitchen: {
                widthFeet: "10",
                lengthFeet: "12",
                heightFeet: "8"
            }
        },
        materialBoardLocksByRoom: {
            kitchen: {
                Comptoirs: true
            }
        },
        estimateSnapshotsByRoom: {
            kitchen: {
                savedAt: "2026-04-05T18:00:00.000Z",
                scopeLabel: "Cuisine complète",
                range: { low: 18000, high: 24000, mid: 21000 },
                estimateConfidence: {
                    label: "Élevée"
                }
            }
        },
        trackedMaterialProductsByRoom: {
            kitchen: [
                { label: "Quartz", merchant: "Test" }
            ]
        },
        commercialAdjustmentsByRoom: {
            kitchen: {
                overheadPercent: 9,
                profitPercent: 6,
                reservePercent: 3
            }
        },
        propertyContextByRoom: {
            kitchen: {
                region: "Grand Montreal",
                propertyType: "condo",
                occupancyState: "occupied"
            }
        },
        materialConfirmations: {
            kitchen: {
                countertopMaterial: "Quartz blanc"
            }
        },
        submissionAfterPhoto: {
            dataUrl: "data:image/jpeg;base64,after-photo"
        },
        submissionAfterPhotoName: "apres.jpg",
        photoEditBaseImage: {
            dataUrl: "data:image/jpeg;base64,edit-base"
        }
    };

    const normalized = normalizeProjectVersionPayload(payload);

    assert.deepEqual(normalized.cabinetMeasurements, payload.cabinetMeasurements);
    assert.deepEqual(normalized.contractorPricingDraftsByRoom, payload.contractorPricingDraftsByRoom);
    assert.deepEqual(normalized.roomDimensionsByRoom, payload.roomDimensionsByRoom);
    assert.deepEqual(normalized.materialBoardLocksByRoom, payload.materialBoardLocksByRoom);
    assert.deepEqual(normalized.estimateSnapshotsByRoom, payload.estimateSnapshotsByRoom);
    assert.deepEqual(normalized.trackedMaterialProductsByRoom, payload.trackedMaterialProductsByRoom);
    assert.deepEqual(normalized.commercialAdjustmentsByRoom, payload.commercialAdjustmentsByRoom);
    assert.deepEqual(normalized.propertyContextByRoom, payload.propertyContextByRoom);
    assert.deepEqual(normalized.materialConfirmations, payload.materialConfirmations);
    assert.deepEqual(normalized.submissionAfterPhoto, payload.submissionAfterPhoto);
    assert.equal(normalized.submissionAfterPhotoName, payload.submissionAfterPhotoName);
    assert.deepEqual(normalized.photoEditBaseImage, payload.photoEditBaseImage);
});