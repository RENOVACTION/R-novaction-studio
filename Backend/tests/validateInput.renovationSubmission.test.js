const test = require("node:test");
const assert = require("node:assert/strict");

const { validateRenovationSubmissionPayload } = require("../utils/validateInput");

test("accepts an inspiration image as the comparison target for estimate analysis", () => {
    const payload = validateRenovationSubmissionPayload({
        roomKind: "kitchen",
        beforeImage: {
            name: "before.jpg",
            dataUrl: "data:image/jpeg;base64,before-image"
        },
        inspirationImage: {
            name: "model.jpg",
            dataUrl: "data:image/jpeg;base64,model-image"
        },
        analysisMode: "inspiration-estimate"
    });

    assert.equal(payload.analysisMode, "inspiration-estimate");
    assert.equal(payload.afterImage.name, "model.jpg");
    assert.equal(payload.afterImage.source, "data:image/jpeg;base64,model-image");
    assert.equal(payload.inspirationImage.source, "data:image/jpeg;base64,model-image");
});

test("falls back to inspiration-estimate mode when only a model photo is provided", () => {
    const payload = validateRenovationSubmissionPayload({
        roomKind: "bathroom",
        beforeImage: {
            name: "before.jpg",
            dataUrl: "data:image/jpeg;base64,before-bath"
        },
        inspirationImage: {
            name: "model.jpg",
            dataUrl: "data:image/jpeg;base64,model-bath"
        }
    });

    assert.equal(payload.analysisMode, "inspiration-estimate");
    assert.equal(payload.afterImage.source, "data:image/jpeg;base64,model-bath");
});

test("normalizes borough and protected-sector property context for renovation submission analysis", () => {
    const payload = validateRenovationSubmissionPayload({
        roomKind: "kitchen",
        beforeImage: {
            name: "before.jpg",
            dataUrl: "data:image/jpeg;base64,before-kitchen"
        },
        afterImage: {
            name: "after.jpg",
            dataUrl: "data:image/jpeg;base64,after-kitchen"
        },
        region: "Grand Montreal",
        city: "Montreal",
        postalCode: "h2x1y4",
        arrondissement: "Rosemont-La Petite-Patrie",
        propertyType: "house",
        occupancyState: "occupied",
        constructionPeriod: "before1960",
        protectedSectorState: "heritage"
    });

    assert.equal(payload.region, "Grand Montreal");
    assert.equal(payload.city, "Montreal");
    assert.equal(payload.postalCode, "H2X 1Y4");
    assert.equal(payload.borough, "Rosemont-La Petite-Patrie");
    assert.equal(payload.constructionPeriod, "pre-1960");
    assert.equal(payload.protectedSectorState, "heritage");
});