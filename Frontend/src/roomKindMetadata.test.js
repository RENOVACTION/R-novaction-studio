import { describe, expect, it } from "vitest";

import {
    formatRoomKindLabel,
    getRoomKindDefinition,
    getRoomKindFamily,
    normalizeEstimateRoomKind
} from "./roomKindMetadata.js";

describe("roomKindMetadata", () => {
    it("normalizes basement, office, and laundry room kinds", () => {
        expect(normalizeEstimateRoomKind("sous-sol")).toBe("basement");
        expect(normalizeEstimateRoomKind("bureau")).toBe("office");
        expect(normalizeEstimateRoomKind("Buanderie")).toBe("laundry");
    });

    it("maps office into the dry-room family", () => {
        expect(getRoomKindFamily("office")).toBe("dry-room");
    });

    it("returns richer room labels and definitions", () => {
        expect(formatRoomKindLabel("laundry", "fr")).toBe("buanderie");
        expect(formatRoomKindLabel("basement", "en")).toBe("Basement");
        expect(getRoomKindDefinition("office").renderLabel).toBe("office renovation render");
    });
});