// Diagnostic: detect why some rooms are missed in the user's plan.
import { getRoomFloorFaces } from "./src/plannerModel.js";

const walls = [
    { id: 1, x1: 120, y1: 160, x2: 810, y2: 160 },
    { id: 2, x1: 810, y1: 160, x2: 810, y2: 440 },
    { id: 3, x1: 810, y1: 440, x2: 120, y2: 440 },
    { id: 4, x1: 120, y1: 440, x2: 120, y2: 160 },
    { id: 5, x1: 120, y1: 440, x2: 120, y2: 520 },
    { id: 8, x1: 120, y1: 520, x2: 480, y2: 520 },
    { id: 9, x1: 480, y1: 520, x2: 490, y2: 520 },
    { id: 10, x1: 490, y1: 520, x2: 490, y2: 440 },
    { id: 14, x1: 490, y1: 520, x2: 890, y2: 520 },
    { id: 16, x1: 890, y1: 520, x2: 1190, y2: 520 },
    { id: 17, x1: 1190, y1: 520, x2: 1200, y2: 520 },
    { id: 18, x1: 1200, y1: 520, x2: 1200, y2: 160 },
    { id: 20, x1: 810, y1: 160, x2: 1200, y2: 160 },
    { id: 22, x1: 120, y1: 520, x2: 120, y2: 880 },
    { id: 23, x1: 120, y1: 880, x2: 680, y2: 880 },
    { id: 25, x1: 680, y1: 880, x2: 680, y2: 520 },
    { id: 27, x1: 1200, y1: 520, x2: 1200, y2: 880 },
    { id: 28, x1: 1200, y1: 880, x2: 1210, y2: 880 },
    { id: 29, x1: 1210, y1: 880, x2: 680, y2: 880 },
    { id: 36, x1: 680, y1: 760, x2: 760, y2: 760 },
    { id: 38, x1: 760, y1: 760, x2: 760, y2: 880 },
    { id: 42, x1: 870, y1: 880, x2: 870, y2: 520 },
    { id: 46, x1: 300, y1: 520, x2: 300, y2: 440 },
    { id: 54, x1: 870, y1: 520, x2: 870, y2: 440 },
    { id: 58, x1: 870, y1: 440, x2: 810, y2: 440 },
    { id: 68, x1: 308, y1: 160, x2: 1200, y2: 160 },
    { id: 70, x1: 330, y1: 160, x2: 330, y2: 360 },
    { id: 73, x1: 330, y1: 360, x2: 120, y2: 360 },
    { id: 76, x1: 330, y1: 360, x2: 570, y2: 360 },
    { id: 77, x1: 570, y1: 360, x2: 580, y2: 360 },
    { id: 78, x1: 580, y1: 360, x2: 580, y2: 160 },
    { id: 83, x1: 690, y1: 440, x2: 690, y2: 320 },
    { id: 84, x1: 690, y1: 320, x2: 700, y2: 320 },
    { id: 85, x1: 700, y1: 320, x2: 810, y2: 320 },
    { id: 91, x1: 350, y1: 880, x2: 350, y2: 680 },
    { id: 94, x1: 350, y1: 680, x2: 120, y2: 680 },
    { id: 97, x1: 232, y1: 360, x2: 232, y2: 320 },
    { id: 98, x1: 232, y1: 320, x2: 242, y2: 320 },
    { id: 110, x1: 350, y1: 680, x2: 350, y2: 520 },
    { id: 113, x1: 570, y1: 880, x2: 570, y2: 760 },
    { id: 114, x1: 570, y1: 760, x2: 580, y2: 760 },
    { id: 115, x1: 580, y1: 760, x2: 680, y2: 760 },
];

const normalized = walls.map((w) => ({
    id: w.id,
    start: { x: w.x1, y: w.y1 },
    end: { x: w.x2, y: w.y2 }
}));

// normalizeSegmentCollection expects different shape; mock minimal:
const faces = getRoomFloorFaces({ walls });
console.log(`\nFaces detected: ${faces.length}\n`);
faces.forEach((face, i) => {
    const xs = face.map((p) => p.x);
    const ys = face.map((p) => p.y);
    const w = (Math.max(...xs) - Math.min(...xs)) / 20;
    const h = (Math.max(...ys) - Math.min(...ys)) / 20;
    let twiceArea = 0;
    for (let j = 0; j < face.length; j += 1) {
        const a = face[j];
        const b = face[(j + 1) % face.length];
        twiceArea += a.x * b.y - b.x * a.y;
    }
    const area = Math.abs(twiceArea) / 2 / 400;
    console.log(`  Face ${i}: bbox ${w.toFixed(2)} × ${h.toFixed(2)} ft, area ${area.toFixed(1)} sqft, ${face.length} verts`);
    console.log(`    bbox(px): x[${Math.min(...xs)}-${Math.max(...xs)}], y[${Math.min(...ys)}-${Math.max(...ys)}]`);
});

// Expected staircase: x=[570-760], y=[760-880] -> 9.5 × 6 ft
// Expected top-left room: x=[120-330], y=[160-360] -> 10.5 × 10 ft
// Expected top-middle room: x=[330-580], y=[160-360] -> 12.5 × 10 ft
const expected = [
    { name: "stair", bbox: [570, 760, 760, 880] },
    { name: "top-A", bbox: [120, 160, 330, 360] },
    { name: "top-B", bbox: [330, 160, 580, 360] },
    { name: "top-C", bbox: [580, 160, 690, 320] },
    { name: "top-D", bbox: [700, 160, 810, 320] }
];
console.log("\nExpected coverage:");
expected.forEach((exp) => {
    const found = faces.find((face) => {
        const xs = face.map((p) => p.x);
        const ys = face.map((p) => p.y);
        return Math.abs(Math.min(...xs) - exp.bbox[0]) < 15
            && Math.abs(Math.min(...ys) - exp.bbox[1]) < 15
            && Math.abs(Math.max(...xs) - exp.bbox[2]) < 15
            && Math.abs(Math.max(...ys) - exp.bbox[3]) < 15;
    });
    console.log(`  ${exp.name}: ${found ? "FOUND" : "MISSING"}`);
});
