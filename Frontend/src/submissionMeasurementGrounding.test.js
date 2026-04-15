import { describe, expect, it } from "vitest";

import {
    buildCabinetMeasurementDraftFromSuggestion,
    buildCountertopMeasurementDraftFromProject,
    buildKitchenCabinetMeasurementSuggestion,
    buildSubmissionPlanWallAlignment,
    groundKitchenCountertopProject
} from "./submissionMeasurementGrounding.js";

function createRectangularPlan() {
    return {
        scale: { pixelsPerFoot: 10 },
        walls: [
            { id: 1, x1: 0, y1: 0, x2: 100, y2: 0 },
            { id: 2, x1: 100, y1: 0, x2: 100, y2: 80 },
            { id: 3, x1: 100, y1: 80, x2: 0, y2: 80 },
            { id: 4, x1: 0, y1: 80, x2: 0, y2: 0 }
        ],
        doors: [
            { id: 10, x1: 30, y1: 0, x2: 50, y2: 0 }
        ],
        windows: [
            { id: 20, x1: 20, y1: 80, x2: 50, y2: 80 }
        ]
    };
}

function createSubmissionAnalysis() {
    return {
        measurementGroundingHypotheses: {
            layoutPattern: "single-wall",
            dominantWallRelations: ["back-wall"],
            recommendedMeasurementSource: "hybrid"
        },
        changeRecords: [
            {
                element: "Comptoirs",
                afterPlacement: { wallRelation: "back-wall", alignment: "center" }
            },
            {
                element: "Armoires",
                afterPlacement: { wallRelation: "back-wall", alignment: "center" }
            }
        ]
    };
}

describe("submissionMeasurementGrounding", () => {
    it("maps entry, side, and back walls from a door-anchored rectangular plan", () => {
        const alignment = buildSubmissionPlanWallAlignment({
            plan: createRectangularPlan(),
            submissionAnalysis: createSubmissionAnalysis()
        });

        expect(alignment?.hasDoorAnchoredEntry).toBe(true);
        expect(alignment?.entryWallIndex).toBe(0);
        expect(alignment?.relationWallMap["entry-wall"]?.[0]).toMatchObject({
            lengthFeet: 10,
            doorDeductionFeet: 2
        });
        expect(alignment?.relationWallMap["back-wall"]?.[0]).toMatchObject({
            lengthFeet: 10,
            windowDeductionFeet: 3
        });
        expect(alignment?.relationWallMap["left-of-entry"]?.[0]?.lengthFeet).toBe(8);
        expect(alignment?.relationWallMap["right-of-entry"]?.[0]?.lengthFeet).toBe(8);
    });

    it("grounds countertop span against the mapped visible wall before building the Budget draft", () => {
        const alignment = buildSubmissionPlanWallAlignment({
            plan: createRectangularPlan(),
            submissionAnalysis: createSubmissionAnalysis()
        });
        const groundedProject = groundKitchenCountertopProject({
            perimeterLinearFeet: 13,
            perimeterDepthFeet: 2.1,
            islandLengthFeet: 5,
            islandDepthFeet: 3.5,
            detailLine: "13 pi lin. peripherie • ilot 5 x 3.5 pi",
            cutoutCount: 2,
            faucetHoleCount: 1,
            seamCount: 2,
            materialSelection: "Quartz"
        }, alignment);
        const measurementDraft = buildCountertopMeasurementDraftFromProject(groundedProject, "kitchen");

        expect(groundedProject?.sourceKind).toBe("plan-photo");
        expect(groundedProject?.perimeterLinearFeet).toBe(9.6);
        expect(groundedProject?.detailLine || "").toMatch(/plan\/photo mur du fond utile 10 pi/i);
        expect(measurementDraft).toMatchObject({
            useManual: true,
            widthFeet: "2.1",
            lengthFeet: "9.6",
            islandEnabled: true,
            islandLengthFeet: "5",
            islandDepthFeet: "3.5"
        });
    });

    it("builds a cabinet draft from the mapped wall span and window deductions", () => {
        const alignment = buildSubmissionPlanWallAlignment({
            plan: createRectangularPlan(),
            submissionAnalysis: createSubmissionAnalysis()
        });
        const cabinetSuggestion = buildKitchenCabinetMeasurementSuggestion({
            wallMountedLowerLinearFeet: 12,
            lowerLinearFeet: 12,
            upperLinearFeet: 9,
            islandLinearFeet: 3
        }, alignment);
        const measurementDraft = buildCabinetMeasurementDraftFromSuggestion(cabinetSuggestion);

        expect(cabinetSuggestion?.sourceKind).toBe("plan-photo");
        expect(cabinetSuggestion?.lowerLinearFeet).toBe(9.6);
        expect(cabinetSuggestion?.upperLinearFeet).toBe(6.4);
        expect(cabinetSuggestion?.detailLine || "").toMatch(/mur du fond/i);
        expect(measurementDraft).toMatchObject({
            useManual: true,
            lowerLinearFeet: "9.6",
            upperLinearFeet: "6.4",
            islandEnabled: true,
            islandLinearFeet: "3"
        });
    });
});