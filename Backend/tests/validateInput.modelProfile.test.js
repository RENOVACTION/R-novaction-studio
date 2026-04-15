const test = require("node:test");
const assert = require("node:assert/strict");

const { validateModelProfileSelection } = require("../utils/validateInput");

test("accepts the nano room-edit profile", () => {
    assert.equal(validateModelProfileSelection("nano"), "nano");
    assert.equal(validateModelProfileSelection("NANO"), "nano");
});

test("rejects unknown model profiles", () => {
    assert.throws(() => validateModelProfileSelection("banana-2"), /modelProfile doit etre 'flux', 'flux2', 'seedream' ou 'nano'/i);
});