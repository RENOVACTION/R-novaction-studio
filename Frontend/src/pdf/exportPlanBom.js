/* Rendu PDF du Métré / BOM (Bill of Materials) — extrait de
 * RoomEditor.jsx > exportPlanPlannerToPdf (Phase 1.3 refactor).
 *
 * Deux sous-sections successives :
 *   1. Surfaces par pièce (2 colonnes) + totaux.
 *   2. Matériaux groupés par phase de chantier (démolition →
 *      rough-in → enveloppe → fermeture → finitions → extras),
 *      en tableau zébré avec bandeaux colorés.
 *
 * Pré-requis :
 *   - `pdf.text(...)` doit être patché par patchPdfTextWithSanitizer
 *     (sinon les caractères hors Latin-1 seront corrompus dans les
 *     en-têtes de phase, pastilles, etc.).
 *   - Les fontes Helvetica (normal/bold/italic) doivent être dispos
 *     (jsPDF par défaut).
 *
 * Sécurité :
 *   - Toutes les écritures sont protégées par les helpers (ensureBomFits,
 *     ensureMatRow) qui paginent automatiquement.
 *   - L'appelant DOIT lui-même encapsuler ce rendu dans un try/catch :
 *     le métré ne doit JAMAIS bloquer l'export PDF.
 */

import { BOM_PHASES } from "../bom/bomKits.js";
import { isDiscreteUnit } from "../bom/bomEngine.js";
import { sanitizePdfText } from "./pdfTextSanitizer.js";
import { fmtNum, fmtInt } from "./pdfFormatters.js";

export function renderPlanBomToPdf({
    pdf,
    pageW,
    pageH,
    margin,
    titleY,
    newPage,
    drawHeader,
    bomResult,
    language,
}) {
    if (!bomResult || !Array.isArray(bomResult.rooms) || bomResult.rooms.length === 0) {
        return;
    }

    const bomLang = language === "en" ? "en" : "fr";
    const areaUnitBom = bomLang === "en" ? "sq ft" : "pi²";
    const lenUnitBom = bomLang === "en" ? "ft" : "pi";
    // Alias vers le sanitizer partagé (cf. ./pdfTextSanitizer.js).
    // Conservé pour les appels via splitTextToSize / getTextWidth
    // qui ne passent pas par le pdf.text monkey-patché.
    const sanitizePdf = sanitizePdfText;

    newPage(bomLang === "en" ? "Surfaces & materials" : "Métré — Surfaces & matériaux");

    // ── Section 1 : surfaces par pièce (deux colonnes) ──
    const bomStartY = titleY + 12;
    const bomBottomY = pageH - margin - 6;
    const bomColW = (pageW - margin * 2 - 8) / 2;
    const bomCols = [
        { x: margin, y: bomStartY },
        { x: margin + bomColW + 8, y: bomStartY }
    ];
    let bomColIdx = 0;
    // Hauteur de ligne agrandie pour lecture entrepreneur
    // (anciennement 4.8 / 9.5pt → 5.6 / 10.5pt).
    const bomLineH = 5.6;

    const ensureBomFits = (neededLines) => {
        const col = bomCols[bomColIdx];
        if (col.y + neededLines * bomLineH > bomBottomY) {
            if (bomColIdx === 0) {
                bomColIdx = 1;
            } else {
                pdf.addPage();
                drawHeader(bomLang === "en" ? "Surfaces & materials (continued)" : "Métré — Surfaces & matériaux (suite)");
                bomCols[0].y = bomStartY;
                bomCols[1].y = bomStartY;
                bomColIdx = 0;
            }
        }
    };

    const writeBomLine = (text, options = {}) => {
        ensureBomFits(1);
        const c = bomCols[bomColIdx];
        pdf.setFont("helvetica", options.bold ? "bold" : (options.italic ? "italic" : "normal"));
        pdf.setFontSize(options.size || 10.5);
        if (options.color) pdf.setTextColor(options.color[0], options.color[1], options.color[2]);
        else pdf.setTextColor(40, 50, 65);
        const wrapped = pdf.splitTextToSize(sanitizePdf(text), bomColW - 2);
        wrapped.forEach((ln) => {
            pdf.text(ln, c.x, c.y);
            c.y += bomLineH;
        });
    };

    // Heading
    writeBomLine(bomLang === "en" ? "Per-room surfaces" : "Surfaces par pièce", { bold: true, size: 13.5, color: [20, 30, 40] });
    bomCols[0].y += 2;
    bomCols[1].y = bomCols[0].y;

    // Per-room block
    bomResult.rooms.forEach((room) => {
        const linesNeeded = room.excluded ? 4 : 7;
        ensureBomFits(linesNeeded);
        const headLabel = `${bomLang === "en" ? "Room" : "Pièce"} ${room.number} — ${room.kindLabel || ""}${room.excluded ? (bomLang === "en" ? "  · excluded" : "  · exclue") : ""}`;
        writeBomLine(headLabel, { bold: true, size: 11.5, color: room.excluded ? [140, 145, 155] : [25, 35, 50] });
        if (!room.excluded) {
            writeBomLine(`  ${bomLang === "en" ? "Floor" : "Plancher"} : ${fmtNum(room.floorSf)} ${areaUnitBom}`);
            writeBomLine(`  ${bomLang === "en" ? "Ceiling" : "Plafond"} : ${fmtNum(room.ceilingSf)} ${areaUnitBom}`);
            writeBomLine(`  ${bomLang === "en" ? "Walls (total)" : "Murs (total)"} : ${fmtNum(room.wallSfTotal)} ${areaUnitBom}`);
            writeBomLine(`  ${bomLang === "en" ? "Perimeter" : "Périmètre"} : ${fmtInt(room.perimeterFt)} ${lenUnitBom}  ·  ${bomLang === "en" ? "baseboard" : "plinthes"} ${fmtInt(room.baseboardFt)} ${lenUnitBom}`);
            writeBomLine(`  ${bomLang === "en" ? "Doors / Windows" : "Portes / Fenêtres"} : ${room.doorCount} / ${room.windowCount}`);
        }
        bomCols[bomColIdx].y += 2;
    });

    // Totals
    ensureBomFits(6);
    bomCols[bomColIdx].y += 2;
    writeBomLine(bomLang === "en" ? "Totals (included rooms)" : "Totaux (pièces incluses)", { bold: true, size: 12, color: [20, 30, 40] });
    writeBomLine(`  ${bomLang === "en" ? "Total floor" : "Plancher total"} : ${fmtNum(bomResult.totals.floorSf)} ${areaUnitBom}`);
    writeBomLine(`  ${bomLang === "en" ? "Total ceiling" : "Plafond total"} : ${fmtNum(bomResult.totals.ceilingSf)} ${areaUnitBom}`);
    writeBomLine(`  ${bomLang === "en" ? "Total walls" : "Murs total"} : ${fmtNum(bomResult.totals.wallSfTotal)} ${areaUnitBom}`);
    writeBomLine(`  ${bomLang === "en" ? "Total perimeter" : "Périmètre total"} : ${fmtInt(bomResult.totals.perimeterFt)} ${lenUnitBom}`);
    writeBomLine(`  ${bomLang === "en" ? "Doors / Windows" : "Portes / Fenêtres"} : ${bomResult.totals.doorCount} / ${bomResult.totals.windowCount}`);

    // ── Section 2 : matériaux par PHASE de chantier ──
    //
    // Réorganisation 2026-05 : au lieu d'une simple
    // liste alphabétique de catégories, on regroupe
    // les matériaux par PHASE d'exécution (démolition →
    // rough-in → enveloppe → fermeture → finitions →
    // pièces spécialisées). L'entrepreneur peut ainsi
    // faire ses commandes / voyages quincaillerie dans
    // l'ordre logique du chantier. Polices agrandies,
    // bandeaux colorés par phase et lignes zébrées
    // pour rester lisible sur le site.
    if (Array.isArray(bomResult.byCategory) && bomResult.byCategory.length > 0) {
        // Index byCategory pour lookup rapide par nom de cat.
        const byCat = new Map(bomResult.byCategory.map((g) => [g.category, g]));
        // Compose la liste des phases à rendre :
        // chaque phase ne contient que les catégories
        // qui ont effectivement des items, plus
        // catch-all pour toute catégorie hors phases.
        const usedCats = new Set();
        const phases = BOM_PHASES.map((phase) => {
            const groups = phase.categories
                .map((cat) => byCat.get(cat))
                .filter((g) => g && g.items && g.items.length > 0);
            groups.forEach((g) => usedCats.add(g.category));
            return { ...phase, groups };
        }).filter((p) => p.groups.length > 0);
        // Catégories orphelines (non listées dans BOM_PHASES)
        const orphans = bomResult.byCategory.filter((g) => !usedCats.has(g.category));
        if (orphans.length > 0) {
            phases.push({
                id: "extras",
                labelFr: "Autres matériaux",
                labelEn: "Other materials",
                color: [110, 115, 130],
                groups: orphans
            });
        }

        pdf.addPage();
        drawHeader(bomLang === "en" ? "Material take-off — by construction phase" : "Liste des matériaux — par phase de chantier");

        // Géométrie de la table (A4 paysage, ~269 mm utiles)
        const matX = margin;
        const tableRight = pageW - margin;
        const tableW = tableRight - matX;
        const matRowH = 6.8;        // ↑ de 5.2 → 6.8 pour lisibilité
        const headerRowH = 7.5;
        const phaseBannerH = 9.5;
        let matY = titleY + 10;

        // Positions des colonnes (px depuis matX)
        const colsX = {
            name: matX + 4,        // libellé matériau (gauche)
            qty: matX + 152,       // quantité brute (droite, fin = 174)
            unit: matX + 178,      // unité (gauche)
            waste: matX + 210,     // perte % (droite, fin = 224)
            order: matX + 256      // à commander (droite, fin = tableRight - 2)
        };

        /* Petit utilitaire : texte aligné à droite. */
        const textRight = (str, xRight, y) => {
            const s = sanitizePdf(str);
            const w = pdf.getTextWidth(s);
            pdf.text(s, xRight - w, y);
        };

        const drawMatHeader = () => {
            // Fond de l'entête
            pdf.setFillColor(232, 237, 244);
            pdf.rect(matX, matY - 4, tableW, headerRowH, "F");
            pdf.setDrawColor(190, 200, 215);
            pdf.setLineWidth(0.25);
            pdf.line(matX, matY - 4 + headerRowH, matX + tableW, matY - 4 + headerRowH);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(10.5);
            pdf.setTextColor(25, 35, 55);
            pdf.text(sanitizePdf(bomLang === "en" ? "Material" : "Matériau"), colsX.name, matY);
            textRight(bomLang === "en" ? "Qty" : "Qté",     matX + 174, matY);
            pdf.text(sanitizePdf(bomLang === "en" ? "Unit" : "Unité"), colsX.unit, matY);
            textRight(bomLang === "en" ? "Waste" : "Perte", matX + 224, matY);
            textRight(bomLang === "en" ? "To order" : "À commander", tableRight - 4, matY);
            matY += headerRowH;
        };

        const ensureMatRow = (rowsNeeded = 1) => {
            if (matY + rowsNeeded * matRowH > pageH - margin - 8) {
                pdf.addPage();
                drawHeader(bomLang === "en"
                    ? "Material take-off — by construction phase (continued)"
                    : "Liste des matériaux — par phase de chantier (suite)");
                matY = titleY + 10;
                drawMatHeader();
            }
        };

        const fmtMat = (value, unit) => {
            if (!Number.isFinite(value)) return "-";
            const discrete = isDiscreteUnit(unit);
            const rounded = discrete ? Math.ceil(value) : Math.round(value * 10) / 10;
            return rounded.toLocaleString(bomLang === "en" ? "en-CA" : "fr-CA");
        };

        /* Bandeau de phase coloré pleine largeur, avec
           numérotation, libellé et compte d'items. */
        const drawPhaseBanner = (phase) => {
            ensureMatRow(3);
            matY += 2;
            const itemCount = phase.groups.reduce((n, g) => n + g.items.length, 0);
            const [r, g, b] = phase.color;
            pdf.setFillColor(r, g, b);
            pdf.rect(matX, matY - 5, tableW, phaseBannerH, "F");
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(12.5);
            pdf.setTextColor(255, 255, 255);
            const label = bomLang === "en" ? phase.labelEn : phase.labelFr;
            pdf.text(sanitizePdf(label), matX + 4, matY + 1);
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(9.5);
            const countLbl = bomLang === "en"
                ? `${itemCount} item${itemCount > 1 ? "s" : ""}`
                : `${itemCount} article${itemCount > 1 ? "s" : ""}`;
            textRight(countLbl, tableRight - 4, matY + 1);
            matY += phaseBannerH + 1;
        };

        /* Sous-titre de catégorie : pastille couleur de
           phase + nom de la catégorie + compte. */
        const drawCategoryHeader = (categoryName, count, phaseColor) => {
            ensureMatRow(3);
            matY += 1.5;
            const [pr, pg, pb] = phaseColor;
            // pastille
            pdf.setFillColor(pr, pg, pb);
            pdf.circle(matX + 4, matY - 1.4, 1.6, "F");
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(11.5);
            pdf.setTextColor(30, 40, 55);
            pdf.text(sanitizePdf(`${categoryName}`), matX + 9, matY);
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(9);
            pdf.setTextColor(110, 120, 135);
            pdf.text(sanitizePdf(`(${count})`), matX + 9 + pdf.getTextWidth(sanitizePdf(categoryName)) + 2, matY);
            matY += matRowH;
            drawMatHeader();
        };

        phases.forEach((phase) => {
            drawPhaseBanner(phase);
            phase.groups.forEach((group) => {
                drawCategoryHeader(group.category, group.items.length, phase.color);
                let zebra = false;
                group.items.forEach((item) => {
                    // Hauteur de ligne : 1 si pas de pack,
                    // sinon 2 (ligne pack + couverture brute).
                    const hasPack = item.pack && item.pack.count > 0;
                    const lineH = hasPack ? matRowH * 1.7 : matRowH;
                    // Wrap name
                    const nameLines = pdf.splitTextToSize(
                        sanitizePdf(item.name),
                        colsX.qty - colsX.name - 6
                    );
                    const rowH = Math.max(lineH, nameLines.length * matRowH);
                    ensureMatRow(Math.ceil(rowH / matRowH));
                    // Zebra fond
                    if (zebra) {
                        pdf.setFillColor(246, 248, 251);
                        pdf.rect(matX, matY - 4.6, tableW, rowH, "F");
                    }
                    zebra = !zebra;
                    // Nom du matériau
                    pdf.setFont("helvetica", "normal");
                    pdf.setFontSize(10.5);
                    pdf.setTextColor(40, 50, 65);
                    nameLines.forEach((ln, li) => {
                        pdf.text(ln, colsX.name, matY + li * matRowH);
                    });
                    // Qté brute (droite)
                    pdf.setTextColor(60, 70, 85);
                    textRight(`${fmtMat(item.quantity, item.unit)}`, matX + 174, matY);
                    // Unité
                    pdf.setTextColor(95, 105, 120);
                    pdf.text(sanitizePdf(String(item.unit || "")), colsX.unit, matY);
                    // Perte
                    textRight(`${Math.round(((item.wasteFactor || 1) - 1) * 100)}%`, matX + 224, matY);
                    // À commander (gras)
                    pdf.setFont("helvetica", "bold");
                    pdf.setFontSize(11);
                    pdf.setTextColor(20, 30, 45);
                    if (hasPack) {
                        const packLbl = bomLang === "en" ? item.pack.labelEn : item.pack.labelFr;
                        textRight(`${item.pack.count} ${packLbl}`, tableRight - 4, matY);
                        pdf.setFont("helvetica", "italic");
                        pdf.setFontSize(8.8);
                        pdf.setTextColor(120, 128, 140);
                        textRight(
                            `(${fmtMat(item.orderedQuantity, item.unit)} ${item.unit || ""})`,
                            tableRight - 4,
                            matY + matRowH - 0.2
                        );
                    } else {
                        textRight(`${fmtMat(item.orderedQuantity, item.unit)} ${item.unit || ""}`, tableRight - 4, matY);
                    }
                    matY += rowH;
                });
                matY += 1.5;
            });
        });

        // Bas de page : disclaimer + légende colonnes
        ensureMatRow(4);
        matY += 4;
        pdf.setDrawColor(200, 210, 220);
        pdf.setLineWidth(0.3);
        pdf.line(matX, matY - 2, tableRight, matY - 2);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        pdf.setTextColor(60, 70, 85);
        pdf.text(sanitizePdf(bomLang === "en" ? "Reading the table" : "Lecture du tableau"), matX, matY + 2);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8.8);
        pdf.setTextColor(95, 105, 120);
        const legendLines = bomLang === "en"
            ? [
                "• Qty = raw take-off from the plan (before waste).",
                "• Waste = built-in waste factor (cuts, breakage, layout).",
                "• To order = rounded up quantity, in packaging units when applicable (boxes, rolls, sheets)."
            ]
            : [
                "• Qté = relevé brut tiré du plan (avant perte).",
                "• Perte = facteur de perte intégré (coupes, casse, mise en œuvre).",
                "• À commander = quantité arrondie au supérieur, en unités d'emballage quand applicable (boîtes, rouleaux, panneaux)."
            ];
        legendLines.forEach((ln, li) => {
            pdf.text(sanitizePdf(ln), matX, matY + 6.5 + li * 4.2);
        });
        const disclaimerY = matY + 6.5 + legendLines.length * 4.2 + 2;
        pdf.setFont("helvetica", "italic");
        pdf.setFontSize(8.5);
        pdf.setTextColor(140, 60, 60);
        const disclaimer = bomLang === "en"
            ? "Quantities are estimates — verify with a licensed contractor before purchase."
            : "Quantités estimées — à valider avec un entrepreneur licencié avant l'achat.";
        pdf.text(sanitizePdf(disclaimer), matX, disclaimerY);
    }
}
