import { describe, expect, it } from "vitest";

import { buildDominantDesignBrief, summarizeDominantDesignBrief } from "./dominantDesignBrief.js";

describe("dominantDesignBrief", () => {
    it("builds a compact kitchen brief from the strongest finish drivers", () => {
        const brief = buildDominantDesignBrief("kitchen", {
            Palettes: "Noyer et ivoire",
            Armoires: "MDF laqué • Mat",
            Comptoirs: "Quartz blanc veiné",
            Dosserets: "Métro blanc",
            Plancher: "Vinyle SPC chêne blond",
            Robinetterie: "Noir mat",
            Poignées: "Noir mat",
            "Micro-ondes": "Tiroir"
        });

        expect(brief).toEqual({
            palette: "Noyer et ivoire",
            cabinetry: "MDF laqué • Mat",
            countertop: "Quartz blanc veiné",
            backsplash: "Métro blanc",
            floor: "Vinyle SPC chêne blond",
            metalFinish: "Noir mat"
        });
        expect(summarizeDominantDesignBrief("kitchen", brief)).toContain("Cabinet look: MDF laqué • Mat");
        expect(summarizeDominantDesignBrief("kitchen", brief)).toContain("Floor look: Vinyle SPC chêne blond");
        expect(summarizeDominantDesignBrief("kitchen", brief)).not.toContain("Micro-ondes");
    });

    it("builds a bathroom brief with vanity and tile looks while omitting empty values", () => {
        const brief = buildDominantDesignBrief("bathroom", {
            Palettes: "Aucune palette",
            "Type de base": "Meuble vanité avec comptoir",
            "Installation vanité": "Flottante",
            "Configuration lavabo": "Double lavabo",
            "Type de comptoir": "Quartz blanc",
            "Tuiles murales - format": "12x24 po (standard moderne)",
            "Couleur tuiles murales": "Greige",
            "Tuiles de sol - format": "24x48",
            "Couleur tuiles de sol": "Taupe",
            Robinetterie: "Nickel brossé"
        });

        expect(brief).toEqual({
            vanity: "Meuble vanité avec comptoir • Flottante • Double lavabo",
            countertop: "Quartz blanc",
            wallTile: "12x24 po (standard moderne) • Greige",
            floorTile: "24x48 • Taupe",
            metalFinish: "Nickel brossé"
        });
        expect(summarizeDominantDesignBrief("bathroom", brief)).toContain("Wall tile look: 12x24 po (standard moderne) • Greige");
        expect(summarizeDominantDesignBrief("bathroom", brief)).not.toContain("Palette:");
    });
});
