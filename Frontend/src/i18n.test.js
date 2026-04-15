import { describe, expect, it } from "vitest";

import { translateUiLabel } from "./i18n.js";

describe("i18n exact label translations", () => {
    it("translates model profile descriptions to English", () => {
        expect(translateUiLabel("en", "Meilleur rendu global pour les visuels de rénovation et les éditions pilotées par image."))
            .toBe("Best overall rendering for renovation visuals and image-driven edits.");
        expect(translateUiLabel("en", "Alternative plus conservatrice si tu veux rester proche du comportement précédent."))
            .toBe("A more conservative alternative if you want to stay close to the previous behavior.");
    });

    it("translates kitchen and bathroom catalog option values", () => {
        expect(translateUiLabel("en", "Graphite et quartz blanc")).toBe("Graphite and white quartz");
        expect(translateUiLabel("en", "Poignées intégrées")).toBe("Integrated handles");
        expect(translateUiLabel("en", "Porcelaine grand format")).toBe("Large-format porcelain");
        expect(translateUiLabel("en", "Avec péninsule")).toBe("With peninsula");
        expect(translateUiLabel("en", "Éclairage")).toBe("Lighting");
        expect(translateUiLabel("en", "Meuble vanité double lavabo")).toBe("Double-sink vanity cabinet");
        expect(translateUiLabel("en", "Douche italienne")).toBe("Curbless shower");
        expect(translateUiLabel("en", "Pose décalée de moitié (brique 1/2)")).toBe("Half-offset layout (1/2 brick)");
    });

    it("translates editable element labels used in generation flows", () => {
        expect(translateUiLabel("en", "Armoires")).toBe("Cabinets");
        expect(translateUiLabel("en", "Comptoir lavabo")).toBe("Vanity countertop");
        expect(translateUiLabel("en", "Cuisinière / Plaque")).toBe("Range / Cooktop");
    });

    it("translates quick-start preset names and descriptions", () => {
        expect(translateUiLabel("en", "Signature moderne")).toBe("Modern signature");
        expect(translateUiLabel("en", "Contraste net, lignes sobres, rendu haut de gamme accessible."))
            .toBe("Clean contrast, restrained lines, and an upscale look that stays attainable.");
        expect(translateUiLabel("en", "Suite double lavabo")).toBe("Double-vanity suite");
    });

    it("translates mission-oriented shell microcopy", () => {
        expect(translateUiLabel("en", "Run actuel")).toBe("Current run");
        expect(translateUiLabel("en", "Mission active")).toBe("Current mission");
        expect(translateUiLabel("en", "Déblocage suivant")).toBe("Next unlock");
        expect(translateUiLabel("en", "Consolider le dossier")).toBe("Consolidate the dossier");
        expect(translateUiLabel("en", "Dossier en consolidation")).toBe("Dossier in consolidation");
        expect(translateUiLabel("en", "Dossier")).toBe("Dossier");
        expect(translateUiLabel("en", "Présentation client")).toBe("Shared presentation");
        expect(translateUiLabel("en", "Présentation partagée")).toBe("Shared presentation");
        expect(translateUiLabel("en", "Budget partagé resserré, prêt à présenter et partager."))
            .toBe("Shared budget tightened, ready to present and share.");
        expect(translateUiLabel("en", "Version partagée: réglages internes masqués.")).toBe("Shared version: internal settings are hidden.");
        expect(translateUiLabel("en", "Du brief d'inspiration jusqu'au montage du dossier, tout reste dans le même espace de travail."))
            .toBe("From the inspiration brief to dossier assembly, everything stays in the same workspace.");
        expect(translateUiLabel("en", "Une lecture claire de l'étape active, de la prochaine décision et du passage au dossier."))
            .toBe("A clear read of the active step, the next decision, and the handoff to dossier consolidation.");
        expect(translateUiLabel("en", "Le projet peut maintenant avancer vers la consolidation du dossier."))
            .toBe("The project can now move toward dossier consolidation.");
        expect(translateUiLabel("en", "Le dossier est prêt pour l'export. Finalise le PDF ou compare encore les versions avant partage."))
            .toBe("The dossier is ready for export. Finalize the PDF or compare versions one last time before sharing.");
    });

    it("translates the submission-analysis workflow copy", () => {
        expect(translateUiLabel("en", "Analyse de soumission")).toBe("Estimate analysis");
        expect(translateUiLabel("en", "Retoucher un visuel, modifier une photo ou lancer une analyse photo."))
            .toBe("Retouch a visual, edit a photo, or run a photo analysis.");
    });
});