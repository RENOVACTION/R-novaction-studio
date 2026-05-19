/* Helpers de mise en page PDF (jsPDF) partagés entre exports.
 *
 * Factory pattern : on bind un jsPDF + ses constantes de page une seule
 * fois, et on récupère 4 helpers prêts à l'emploi.
 *
 * Hypothèses :
 *   - `pdf.text(...)` est déjà patché par `patchPdfTextWithSanitizer`
 *     (sinon les caractères hors Latin-1 seront corrompus).
 *   - Toutes les coordonnées sont en mm.
 *
 * État encapsulé :
 *   - `pageIndex` (mutable) : index de page courant, incrémenté à
 *     chaque appel de `newPage(...)`. Premier appel ne fait PAS
 *     `addPage()` (la première page existe déjà).
 */

export function createPdfLayoutHelpers({
    pdf,
    pageW,
    margin,
    titleY,
    projectLabel,
    generatedOn,
}) {
    let pageIndex = 0;

    function drawHeader(title) {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(16);
        pdf.setTextColor(20, 30, 40);
        pdf.text(title, margin, titleY);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9);
        pdf.setTextColor(110, 120, 130);
        pdf.text(`${projectLabel}  ·  ${generatedOn}`, pageW - margin, titleY, { align: "right" });
        pdf.setDrawColor(220, 224, 230);
        pdf.setLineWidth(0.2);
        pdf.line(margin, titleY + 3, pageW - margin, titleY + 3);
    }

    function drawCaption(label, y) {
        pdf.setFont("helvetica", "italic");
        pdf.setFontSize(10);
        pdf.setTextColor(80, 90, 100);
        pdf.text(label, pageW / 2, y, { align: "center" });
    }

    /* Place une image (dataURL PNG) en "fit" centré dans la box donnée.
     * Renvoie une promesse qui résout TOUJOURS (les erreurs d'image
     * isolées ne doivent pas casser tout le PDF). */
    function placeImageFit(dataUrl, x, y, w, h) {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                const ratio = img.naturalWidth / Math.max(img.naturalHeight, 1);
                const boxRatio = w / h;
                let drawW = w;
                let drawH = h;
                if (ratio > boxRatio) {
                    drawH = w / ratio;
                } else {
                    drawW = h * ratio;
                }
                const offsetX = x + (w - drawW) / 2;
                const offsetY = y + (h - drawH) / 2;
                try {
                    pdf.addImage(dataUrl, "PNG", offsetX, offsetY, drawW, drawH, undefined, "FAST");
                } catch {
                    /* one bad snapshot shouldn't break the whole PDF */
                }
                resolve();
            };
            img.onerror = () => resolve();
            img.src = dataUrl;
        });
    }

    function newPage(title) {
        if (pageIndex > 0) pdf.addPage();
        pageIndex += 1;
        drawHeader(title);
    }

    return { drawHeader, drawCaption, placeImageFit, newPage };
}
