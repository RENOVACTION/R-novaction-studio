const test = require("node:test");
const assert = require("node:assert/strict");

const {
    formatEstimateRoomKind,
    getDefaultTargetElementForRoomKind,
    getEstimateRoomFamily,
    normalizeEstimateRoomKind
} = require("../utils/estimateRoomKind");

test("normalizes supported estimate room kinds beyond kitchen and bathroom", () => {
    assert.equal(normalizeEstimateRoomKind("sous-sol"), "basement");
    assert.equal(normalizeEstimateRoomKind("bureau"), "office");
    assert.equal(normalizeEstimateRoomKind("Buanderie"), "laundry");
    assert.equal(normalizeEstimateRoomKind("mudroom"), "mudroom");
});

test("maps dry rooms and laundry into the expected families", () => {
    assert.equal(getEstimateRoomFamily("office"), "dry-room");
    assert.equal(getEstimateRoomFamily("hallway"), "dry-room");
    assert.equal(getEstimateRoomFamily("laundry"), "laundry");
    assert.equal(getEstimateRoomFamily("basement"), "basement");
});

test("formats localized room labels and default target elements", () => {
    assert.equal(formatEstimateRoomKind("laundry", "fr"), "buanderie");
    assert.equal(formatEstimateRoomKind("basement", "en"), "basement");
    assert.equal(getDefaultTargetElementForRoomKind("laundry"), "Rangement");
    assert.equal(getDefaultTargetElementForRoomKind("office"), "Plancher");
});