import { buildClientEstimatePresentation } from "./clientEstimatePresentation.js";

const PDF_FRENCH_REPLACEMENTS = [
    [/\bEmise\b/g, "Émise"],
    [/\bNumero\b/g, "Numéro"],
    [/\bValidite\b/g, "Validité"],
    [/\bPortee\b/g, "Portée"],
    [/\bReference\b/g, "Référence"],
    [/\bRepresentant\b/g, "Représentant"],
    [/\bEtape\b/g, "Étape"],
    [/\bEcheancier\b/g, "Échéancier"],
    [/\bDelais\b/g, "Délais"],
    [/\bModalites\b/g, "Modalités"],
    [/\bTaxes estimees\b/g, "Taxes estimées"],
    [/\bestimes\b/g, "estimés"],
    [/\bestimees\b/g, "estimées"],
    [/\bconseille\b/g, "conseillé"],
    [/\bconseillee\b/g, "conseillée"],
    [/\bmateriaux\b/g, "matériaux"],
    [/\bMateriaux\b/g, "Matériaux"],
    [/\bceramique\b/g, "céramique"],
    [/\bCeramique\b/g, "Céramique"],
    [/\bdebris\b/g, "débris"],
    [/\bDebris\b/g, "Débris"],
    [/\betancheite\b/g, "étanchéité"],
    [/\bEtancheite\b/g, "Étanchéité"],
    [/\beclairage\b/g, "éclairage"],
    [/\bEclairage\b/g, "Éclairage"],
    [/\belectrique\b/g, "électrique"],
    [/\bElectrique\b/g, "Électrique"],
    [/\belectricite\b/g, "électricité"],
    [/\bElectricite\b/g, "Électricité"],
    [/\bev(i|í)er\b/g, "évier"],
    [/\bEvier\b/g, "Évier"],
    [/\bRenovation\b/g, "Rénovation"],
    [/\brenovation\b/g, "rénovation"],
    [/\bpiece\b/g, "pièce"],
    [/\bPiece\b/g, "Pièce"],
    [/\bprevue\b/g, "prévue"],
    [/\bprevus\b/g, "prévus"],
    [/\bprevu\b/g, "prévu"],
    [/\bnegatif\b/g, "négatif"],
    [/\bnegative\b/g, "négative"],
    [/\bsecurisation\b/g, "sécurisation"],
    [/\bindiquees\b/g, "indiquées"],
    [/\breference\b/g, "référence"],
    [/\bpresente\b/g, "présentée"],
    [/\bilot\b/g, "îlot"],
    [/\ba compter\b/g, "à compter"],
    [/\bA compter\b/g, "À compter"]
];

function normalizePdfFrenchText(value) {
    if (Array.isArray(value)) {
        return value.map((entry) => normalizePdfFrenchText(entry));
    }

    let text = String(value ?? "");

    /* ---- Sanitize Unicode chars outside jsPDF's WinAnsi glyph set ---- */
    // Smart / curly quotes  →  straight equivalents
    text = text.replace(/[\u2018\u2019\u201A\u02BC\u0060\u00B4]/g, "'");
    text = text.replace(/[\u201C\u201D\u201E\u201F\u00AB\u00BB]/g, '"');
    // Dashes
    text = text.replace(/\u2014/g, " - ");
    text = text.replace(/[\u2013\u2012\u2011\u2010]/g, "-");
    // Spaces
    text = text.replace(/[\u00A0\u2007\u202F]/g, " ");
    text = text.replace(/[\u2009\u2008\u200A\u200B\u2006\u2005\u2004\u2003\u2002]/g, " ");
    text = text.replace(/\u00AD/g, "");
    // Punctuation & symbols
    text = text.replace(/\u2026/g, "...");
    text = text.replace(/\u2022/g, "\u00B7");
    text = text.replace(/\u00D7/g, "x");
    text = text.replace(/\u2264/g, "<=");
    text = text.replace(/\u2265/g, ">=");
    text = text.replace(/\u2192/g, "->");
    text = text.replace(/\u2190/g, "<-");
    text = text.replace(/[\uFEFF\u200E\u200F\u200C\u200D]/g, "");
    // Fractions — keep ½ ¼ ¾ (these are in WinAnsi) but expand others
    text = text.replace(/\u2153/g, "1/3");
    text = text.replace(/\u2154/g, "2/3");
    text = text.replace(/\u2155/g, "1/5");
    text = text.replace(/\u215B/g, "1/8");
    // Strip any remaining character outside the safe printable WinAnsi range
    // Allow: tab(9), newline(10,13), printable ASCII (32-126), and Latin-1 supplement (160-255)
    text = text.replace(/[^\t\n\r\x20-\x7E\xA0-\xFF]/g, "");

    PDF_FRENCH_REPLACEMENTS.forEach(([pattern, replacement]) => {
        text = text.replace(pattern, replacement);
    });

    return text;
}

async function tryFetchImageAsDataUrl(source) {
    if (!source || typeof fetch !== "function") {
        return null;
    }

    try {
        const response = await fetch(source, { cache: "force-cache" });

        if (!response.ok) {
            return null;
        }

        const blob = await response.blob();

        if (!blob.type || !blob.type.startsWith("image/")) {
            return null;
        }

        const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error("FileReader error"));
            reader.readAsDataURL(blob);
        });

        const image = new Image();

        await new Promise((resolve, reject) => {
            image.onload = resolve;
            image.onerror = reject;
            image.src = dataUrl;
        });

        const width = image.naturalWidth || image.width || 0;
        const height = image.naturalHeight || image.height || 0;

        if (!width || !height) {
            return null;
        }

        return {
            imageData: dataUrl,
            format: "PNG",
            width,
            height
        };
    } catch {
        return null;
    }
}

async function tryLoadPdfImage(source, loadImageElement) {
    if (!source) {
        return null;
    }

    const fetchResult = await tryFetchImageAsDataUrl(source);

    if (fetchResult) {
        return fetchResult;
    }

    try {
        const image = await loadImageElement(source, !String(source).startsWith("data:"));

        if (typeof document === "undefined") {
            return {
                imageData: source,
                format: "PNG",
                width: 0,
                height: 0
            };
        }

        const canvas = document.createElement("canvas");
        const width = image.naturalWidth || image.width || 0;
        const height = image.naturalHeight || image.height || 0;

        if (!width || !height) {
            return null;
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");

        if (!ctx) {
            return null;
        }

        ctx.drawImage(image, 0, 0, width, height);

        return {
            imageData: canvas.toDataURL("image/png"),
            format: "PNG",
            width,
            height
        };
    } catch {
        return null;
    }
}

const PDF_CLIENT_PRESENTATION_SECTION_PRIORITY = {
    "execution-narrative": 0,
    work: 1,
    execution: 2,
    material: 3,
    confidence: 4,
    "pricing-references": 5,
    market: 6,
    evidence: 7,
    assumptions: 8,
    terms: 9,
    watch: 10,
    "known-inputs": 11,
    "inferred-inputs": 12,
    "market-context": 13,
    "reviewed-real-jobs": 14,
    "actual-variance": 15,
    "comparable-quotes": 16,
    "photo-evidence": 17,
    "photo-coverage": 18,
    "open-checks": 19
};

function getPdfClientPresentationSectionPriority(section = null) {
    const kind = String(section?.kind || "").trim();
    return Object.prototype.hasOwnProperty.call(PDF_CLIENT_PRESENTATION_SECTION_PRIORITY, kind)
        ? PDF_CLIENT_PRESENTATION_SECTION_PRIORITY[kind]
        : 50;
}

function sortClientPresentationSectionsForPdf(sections = []) {
    return [...(Array.isArray(sections) ? sections : [])].sort((left, right) => {
        const priorityDelta = getPdfClientPresentationSectionPriority(left) - getPdfClientPresentationSectionPriority(right);

        if (priorityDelta !== 0) {
            return priorityDelta;
        }

        return String(left?.title || "").localeCompare(String(right?.title || ""), "fr-CA");
    });
}

export async function exportPresentationPdf({
    brief = "",
    boardItems = [],
    materialBudgetSummary = null,
    buildPaymentScheduleRows,
    companyPdfLogo,
    companyProfile,
    contractorPricingRows = [],
    contractorPricingOptionB = null,
    pdfPricingMode = "grouped",
    estimate,
    clientBudgetScenario,
    formatCurrency,
    generationImageUrl = "",
    referencePhotoUrl = "",
    multiViewSnapshots = null,
    isModificationPresentation = false,
    language = "fr",
    loadImageElement,
    planner3DSnapshot = "",
    planInsights = null,
    roomMeta = null,
    pricingTierLabel,
    projectName,
    roomLabel,
    studioDossier = null
}) {
    if (!estimate || !clientBudgetScenario) {
        throw new Error(language === "en"
            ? "The PDF cannot be generated until the budget and active analysis are ready."
            : "Impossible de générer le PDF tant que le budget et l'analyse active ne sont pas prêts.");
    }

    const [{ jsPDF }] = await Promise.all([
        import("jspdf")
    ]);
    const pdf = new jsPDF({
        orientation: "portrait",
        unit: "pt",
        format: "letter"
    });
    const [brandImage, renderImage, planner3DImage, referenceImage] = await Promise.all([
        tryLoadPdfImage(companyPdfLogo, loadImageElement),
        tryLoadPdfImage(generationImageUrl, loadImageElement),
        tryLoadPdfImage(planner3DSnapshot, loadImageElement),
        tryLoadPdfImage(referencePhotoUrl, loadImageElement)
    ]);
    const multiViewImages = {};
    if (multiViewSnapshots && typeof multiViewSnapshots === "object") {
        const mvEntries = await Promise.all(
            ["front", "top", "right", "hero"].map(async (viewId) => {
                const snap = multiViewSnapshots[viewId];
                if (!snap?.dataUrl) return null;
                const img = await tryLoadPdfImage(snap.dataUrl, loadImageElement);
                return img?.imageData ? { id: viewId, label: snap.label || viewId, image: img } : null;
            })
        );
        mvEntries.filter(Boolean).forEach((entry) => { multiViewImages[entry.id] = entry; });
    }

    if (!brandImage?.imageData) {
        throw new Error("Le logo entreprise du PDF est introuvable ou illisible. Vérifie l'actif Frontend/public/no back card.png.");
    }

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 42;
    const pageInnerTop = margin + 30;
    const pageContentBottom = pageHeight - margin - 10;
    const palette = {
        ink: [12, 32, 64],
        muted: [76, 88, 112],
        line: [218, 225, 236],
        panel: [247, 249, 252],
        brand: [8, 31, 67],
        accent: [34, 74, 140],
        success: [46, 109, 78],
        warm: [145, 96, 20],
        alert: [186, 26, 26],
        cream: [251, 248, 242],
        sky: [237, 243, 252]
    };
    const pdfText = (text, x, y, options) => pdf.text(normalizePdfFrenchText(text), x, y, options);
    const splitPdfText = (text, width, { fontSize = null } = {}) => {
        if (fontSize != null) {
            const prevSize = pdf.getFontSize();
            pdf.setFontSize(fontSize);
            const result = pdf.splitTextToSize(normalizePdfFrenchText(text), width);
            pdf.setFontSize(prevSize);
            return result;
        }
        return pdf.splitTextToSize(normalizePdfFrenchText(text), width);
    };
    const issueDate = new Date();
    const quoteNumber = `DOS-${issueDate.getFullYear()}${String(issueDate.getMonth() + 1).padStart(2, "0")}${String(issueDate.getDate()).padStart(2, "0")}-${String(issueDate.getHours()).padStart(2, "0")}${String(issueDate.getMinutes()).padStart(2, "0")}`;
    const preTaxClientBudget = Math.round(clientBudgetScenario.target || clientBudgetScenario.mid || clientBudgetScenario.high || 0);
    const taxAmount = Math.round(preTaxClientBudget * companyProfile.taxRate);
    const totalWithTax = preTaxClientBudget + taxAmount;
    const preTaxBudgetLow = Math.round(clientBudgetScenario.low || 0);
    const preTaxBudgetHigh = Math.round(clientBudgetScenario.high || clientBudgetScenario.mid || clientBudgetScenario.target || 0);
    const totalWithTaxLow = preTaxBudgetLow + Math.round(preTaxBudgetLow * companyProfile.taxRate);
    const totalWithTaxHigh = preTaxBudgetHigh + Math.round(preTaxBudgetHigh * companyProfile.taxRate);
    const clientBudgetDisplayValue = clientBudgetScenario.isPrecise
        ? `${formatCurrency(preTaxClientBudget)} CAD`
        : `${formatCurrency(preTaxBudgetLow)} à ${formatCurrency(preTaxBudgetHigh)} CAD`;
    const totalWithTaxDisplayValue = clientBudgetScenario.isPrecise
        ? `${formatCurrency(totalWithTax)} CAD`
        : `${formatCurrency(totalWithTaxLow)} à ${formatCurrency(totalWithTaxHigh)} CAD`;
    const taxDisplayValue = clientBudgetScenario.isPrecise
        ? `TPS/TVQ ${Number(companyProfile.taxRate * 100).toFixed(3)} % • ${formatCurrency(taxAmount)} CAD`
        : `TPS/TVQ ${Number(companyProfile.taxRate * 100).toFixed(3)} % • ${formatCurrency(Math.round(preTaxBudgetLow * companyProfile.taxRate))} à ${formatCurrency(Math.round(preTaxBudgetHigh * companyProfile.taxRate))} CAD`;
    const presentationLabel = isModificationPresentation ? "Présentation ciblée des ajustements" : "Présentation budgétaire client";
    const clientPresentation = buildClientEstimatePresentation(estimate, {
        language,
        mode: isModificationPresentation ? "modification" : "full",
        studioDossier
    });
    const pdfExcludedSectionKinds = new Set(["confidence", "evidence", "inferred-inputs", "pricing-references", "market-context", "actual-variance", "photo-coverage"]);
    const pdfClientPresentationSections = sortClientPresentationSectionsForPdf(clientPresentation.sections)
        .filter((section) => !pdfExcludedSectionKinds.has(section.kind));

    let cursorY = 132;

    const drawPageChrome = (sectionLabel) => {
        pdf.setDrawColor(...palette.line);
        pdf.setTextColor(...palette.muted);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8);
        pdf.line(margin, margin - 8, pageWidth - margin, margin - 8);
        pdfText(sectionLabel || "Présentation", margin, margin - 14);
        pdf.setFont("helvetica", "normal");
        const footerParts = [companyProfile.legalName];
        if (companyProfile.phone) footerParts.push(companyProfile.phone);
        footerParts.push(quoteNumber);
        const pageIndex = pdf.getNumberOfPages();
        footerParts.push(`Page ${pageIndex}`);
        pdfText(footerParts.join(" \u2022 "), pageWidth - margin, pageHeight - 16, { align: "right" });
        pdf.line(margin, pageHeight - 24, pageWidth - margin, pageHeight - 24);
        pdf.setTextColor(...palette.ink);
    };
    const addPdfPage = (sectionLabel, topY = pageInnerTop) => {
        pdf.addPage();
        drawPageChrome(sectionLabel);
        cursorY = topY;
    };
    const ensurePdfSpace = (requiredHeight, sectionLabel = "Présentation", topY = pageInnerTop) => {
        if (cursorY + requiredHeight > pageContentBottom) {
            addPdfPage(sectionLabel, topY);
        }
    };
    const getSectionHeaderHeight = (subtitle, width = pageWidth - (margin * 2)) => {
        if (!subtitle) {
            return 24;
        }

        const subtitleLines = splitPdfText(subtitle, width, { fontSize: 9 });
        return 32 + (subtitleLines.length * 11);
    };
    const ensurePdfSectionSpace = (bodyHeight, sectionLabel, subtitle, topY = pageInnerTop) => {
        ensurePdfSpace(getSectionHeaderHeight(subtitle) + bodyHeight, sectionLabel, topY);
    };
    const writeWrappedTextLines = ({ lines, sectionLabel, topY = pageInnerTop, x = margin, lineHeight = 12, paragraphGap = 4 }) => {
        let remainingLines = Array.isArray(lines) ? [...lines] : [];

        while (remainingLines.length > 0) {
            const availableLines = Math.max(1, Math.floor((pageContentBottom - cursorY) / lineHeight));

            if (availableLines <= 0) {
                addPdfPage(sectionLabel, topY);
                continue;
            }

            const chunk = remainingLines.slice(0, availableLines);
            pdfText(chunk, x, cursorY);
            cursorY += chunk.length * lineHeight;
            remainingLines = remainingLines.slice(chunk.length);

            if (remainingLines.length > 0) {
                addPdfPage(sectionLabel, topY);
            }
        }

        cursorY += paragraphGap;
    };
    const drawPanel = (x, y, width, height, fillColor = palette.panel, drawColor = palette.line) => {
        pdf.setFillColor(...fillColor);
        pdf.setDrawColor(...drawColor);
        pdf.roundedRect(x, y, width, height, 10, 10, "FD");
    };
    const drawAccentPanel = (x, y, width, height, fillColor, accentColor) => {
        drawPanel(x, y, width, height, fillColor, palette.line);
        pdf.setFillColor(...accentColor);
        pdf.roundedRect(x, y, 6, height, 6, 6, "F");
    };
    const drawPdfKpiCard = (x, y, width, height, label, value, fillColor, accentColor) => {
        drawAccentPanel(x, y, width, height, fillColor, accentColor);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8);
        pdf.setTextColor(...palette.muted);
        pdfText(label.toUpperCase(), x + 16, y + 18);
        pdf.setFontSize(13);
        pdf.setTextColor(...palette.ink);
        const lines = splitPdfText(value, width - 28, { fontSize: 13 });
        pdfText(lines, x + 16, y + 36);
    };
    const drawWrappedPanelText = ({
        title,
        lines,
        sectionLabel,
        topY = pageInnerTop,
        width = pageWidth - (margin * 2),
        x = margin,
        fillColor = [249, 250, 253],
        accentColor = null,
        textColor = palette.muted,
        lineHeight = 12,
        continuationTitle = title ? `${title} (suite)` : ""
    }) => {
        let remainingLines = Array.isArray(lines) ? [...lines] : [];
        let currentTitle = title;

        if (remainingLines.length === 0) {
            return;
        }

        while (remainingLines.length > 0) {
            const titleHeight = currentTitle ? 18 : 0;
            const availableHeight = pageContentBottom - cursorY;
            const usableHeight = availableHeight - 22 - 16 - titleHeight;

            if (usableHeight < lineHeight) {
                addPdfPage(sectionLabel, topY);
                continue;
            }

            const linesPerPage = Math.max(1, Math.floor(usableHeight / lineHeight));
            const chunk = remainingLines.slice(0, linesPerPage);
            const panelHeight = 22 + 16 + titleHeight + (chunk.length * lineHeight);

            if (accentColor) {
                drawAccentPanel(x, cursorY, width, panelHeight, fillColor, accentColor);
            } else {
                drawPanel(x, cursorY, width, panelHeight, fillColor, palette.line);
            }

            let textY = cursorY + 20;

            if (currentTitle) {
                pdf.setFont("helvetica", "bold");
                pdf.setFontSize(11);
                pdf.setTextColor(...palette.ink);
                pdfText(currentTitle, x + 14, textY);
                textY += 18;
            }

            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(10);
            pdf.setTextColor(...textColor);
            pdfText(chunk, x + 14, textY);
            pdf.setTextColor(...palette.ink);
            cursorY += panelHeight + 10;
            remainingLines = remainingLines.slice(chunk.length);

            if (remainingLines.length > 0) {
                addPdfPage(sectionLabel, topY);
                currentTitle = continuationTitle;
            }
        }
    };
    const LIST_STYLE_SECTION_KINDS = new Set(["execution-narrative", "material", "terms", "watch", "assumptions"]);
    const buildClientPresentationPanelLines = (section) => {
        const contentWidth = pageWidth - (margin * 2) - 28;

        if (!LIST_STYLE_SECTION_KINDS.has(section?.kind)) {
            return splitPdfText(section.items.join(" \u00B7 "), contentWidth, { fontSize: 10 });
        }

        return section.items.flatMap((item, index) => {
            const normalizedItem = String(item || "").trim();

            if (!normalizedItem) {
                return [];
            }

            const wrappedLines = splitPdfText(normalizedItem, contentWidth, { fontSize: 10 });

            if (section.kind === "execution-narrative") {
                const shouldAddSpacer = index === 0
                    || /^\d+\.\s/.test(normalizedItem)
                    || /^\d+\.\d+\s/.test(normalizedItem);

                return shouldAddSpacer && index < section.items.length - 1
                    ? [...wrappedLines, ""]
                    : wrappedLines;
            }

            return wrappedLines;
        });
    };
    const drawSectionHeader = (title, subtitle) => {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(15);
        pdf.setTextColor(...palette.ink);
        pdfText(title, margin, cursorY);
        cursorY += 8;

        if (subtitle) {
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(9);
            pdf.setTextColor(...palette.muted);
            const subtitleLines = splitPdfText(subtitle, pageWidth - (margin * 2), { fontSize: 9 });
            pdfText(subtitleLines, margin, cursorY + 10);
            cursorY += (subtitleLines.length * 11) + 8;
        }

        pdf.setDrawColor(...palette.line);
        pdf.line(margin, cursorY + 2, pageWidth - margin, cursorY + 2);
        cursorY += 16;
    };
    const drawPdfPreviewPanels = (items, topY) => {
        const visibleItems = Array.isArray(items) ? items.filter((item) => item?.image?.imageData && item.image.width && item.image.height) : [];

        if (visibleItems.length === 0) {
            return topY;
        }

        const panelGap = visibleItems.length > 1 ? 14 : 0;
        const panelWidth = (pageWidth - (margin * 2) - (panelGap * Math.max(visibleItems.length - 1, 0))) / visibleItems.length;
        const panelPadding = 14;
        const titleHeight = 18;
        const captionHeight = 24;
        const maxImageHeight = 210;
        const layouts = visibleItems.map((item) => {
            const availableWidth = panelWidth - (panelPadding * 2);
            const scale = Math.min(availableWidth / item.image.width, maxImageHeight / item.image.height);

            return {
                ...item,
                imageWidth: item.image.width * scale,
                imageHeight: item.image.height * scale
            };
        });
        const panelHeight = Math.max(...layouts.map((item) => item.imageHeight)) + titleHeight + captionHeight + (panelPadding * 2) + 8;

        layouts.forEach((item, index) => {
            const panelX = margin + (index * (panelWidth + panelGap));
            const imageX = panelX + ((panelWidth - item.imageWidth) / 2);
            const imageY = topY + panelPadding + titleHeight;
            const captionLines = splitPdfText(item.caption || "", panelWidth - (panelPadding * 2), { fontSize: 8 });
            const captionY = imageY + item.imageHeight + 16;

            drawAccentPanel(panelX, topY, panelWidth, panelHeight, [248, 250, 253], item.accentColor);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(9);
            pdf.setTextColor(...palette.ink);
            pdfText(item.title, panelX + panelPadding, topY + 18);
            pdf.addImage(item.image.imageData, item.image.format, imageX, imageY, item.imageWidth, item.imageHeight);

            if (captionLines.length > 0) {
                pdf.setFont("helvetica", "normal");
                pdf.setFontSize(8);
                pdf.setTextColor(...palette.muted);
                pdfText(captionLines, panelX + panelPadding, captionY);
            }
        });

        pdf.setTextColor(...palette.ink);
        return topY + panelHeight + 16;
    };

    // DEBUG: texte visible en haut de la première page pour vérifier l'exécution du bon code
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(16);
    pdf.setTextColor(186, 26, 26);
    pdf.text("[DEBUG: PDF HEADER]", margin, 40);
    pdf.setTextColor(...palette.ink);
    pdf.setFillColor(...palette.brand);
    pdf.rect(0, 0, pageWidth, 108, "F");

    const logoWidth = 250;
    const logoRatio = brandImage.width && brandImage.height ? (brandImage.height / brandImage.width) : (80 / 230);
    const logoHeight = Math.round(logoWidth * logoRatio);
    pdf.addImage(brandImage.imageData, brandImage.format, margin, 10, logoWidth, logoHeight);

    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    const headerRightX = pageWidth - margin;
    let headerY = 28;
    const companyIdParts = [companyProfile.legalName];
    if (companyProfile.rbq) companyIdParts.push(`RBQ ${companyProfile.rbq}`);
    if (companyProfile.neq) companyIdParts.push(`NEQ ${companyProfile.neq}`);
    pdfText(companyIdParts.join(" \u2022 "), headerRightX, headerY, { align: "right" });
    headerY += 14;
    const contactParts = [companyProfile.phone, companyProfile.email].filter(Boolean);
    if (contactParts.length > 0) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        pdfText(contactParts.join(" \u2022 "), headerRightX, headerY, { align: "right" });
        headerY += 12;
    }
    if (companyProfile.address) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        pdfText(companyProfile.address, headerRightX, headerY, { align: "right" });
        headerY += 12;
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdfText(`Dossier ${quoteNumber}`, headerRightX, headerY, { align: "right" });
    headerY += 12;
    pdfText(`Émis le ${issueDate.toLocaleDateString("fr-CA")} \u2022 Valide ${companyProfile.quoteValidityDays} jours`, headerRightX, headerY, { align: "right" });

    // QR code for website
    let qrImage = null;
    const qrTarget = companyProfile.website || companyProfile.facebook || companyProfile.instagram || "";
    if (qrTarget) {
        try {
            const QRCode = await import("qrcode");
            const qrDataUrl = await QRCode.toDataURL(qrTarget, { width: 200, margin: 1, color: { dark: "#081f43", light: "#ffffff" } });
            qrImage = await tryLoadPdfImage(qrDataUrl, loadImageElement);
        } catch (_qrError) { /* QR generation failed, skip */ }
    }
    if (qrImage?.imageData) {
        const qrSize = 58;
        pdf.addImage(qrImage.imageData, qrImage.format, margin, 108 + 6, qrSize, qrSize);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7);
        pdf.setTextColor(...palette.muted);
        pdfText(companyProfile.website || qrTarget, margin, 108 + 6 + qrSize + 8);
    }

    pdf.setTextColor(...palette.ink);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(22);
    pdfText(projectName, margin, cursorY);
    cursorY += 18;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(...palette.muted);
    pdfText(`${roomLabel} • ${presentationLabel} • ${pricingTierLabel}`, margin, cursorY);
    cursorY += 18;
    pdf.setTextColor(16, 35, 63);

    const coverKpiGap = 12;
    const coverKpiWidth = (pageWidth - (margin * 2) - (coverKpiGap * 2)) / 3;
    const coverKpiHeight = 58;
    const coverKpis = [
        {
            label: "Pièce",
            value: roomLabel,
            fillColor: palette.sky,
            accentColor: palette.accent
        },
        {
            label: "Budget cible",
            value: `${formatCurrency(preTaxClientBudget)} CAD`,
            fillColor: [244, 248, 243],
            accentColor: palette.success
        },
        {
            label: language === "en" ? "Price coherence" : "Cohérence prix",
            value: studioDossier?.summary?.label
                ? `${studioDossier.summary.label} • ${studioDossier.summary.score}/100`
                : (isModificationPresentation ? "Présentation ciblée" : "Présentation complète"),
            fillColor: palette.cream,
            accentColor: palette.warm
        }
    ];

    coverKpis.forEach((item, index) => {
        const cardX = margin + ((coverKpiWidth + coverKpiGap) * index);
        drawPdfKpiCard(cardX, cursorY, coverKpiWidth, coverKpiHeight, item.label, item.value, item.fillColor, item.accentColor);
    });
    cursorY += coverKpiHeight + 16;

    cursorY = drawPdfPreviewPanels([
        {
            title: language === "en" ? "3D volume plan" : "Plan volume 3D",
            caption: language === "en" ? "Measured spatial concept used to validate proportions, circulation, and layout intent before pricing." : "Concept spatial mesuré utilisé pour valider les proportions, la circulation et l'intention d'aménagement avant le chiffrage.",
            image: planner3DImage,
            accentColor: palette.warm
        },
        {
            title: language === "en" ? "Modified final room" : "Photo finale modifiée",
            caption: language === "en" ? "Shared design projection showing the recommended finish direction and expected renovation atmosphere." : "Projection partagée de la proposition finale montrant la direction des finis recommandés et l'ambiance visée après rénovation.",
            image: renderImage,
            accentColor: palette.accent
        }
    ], cursorY - 10);

    const roomHeightFt = Number(roomMeta?.heightFeet) || 0;
    const floorAreaSqFt = Number(planInsights?.quantities?.floorAreaSqFt) || 0;
    const wallLinearFt = Number(planInsights?.quantities?.wallLinearFeet) || 0;
    const wallSurfaceSqFt = roomHeightFt > 0 && wallLinearFt > 0 ? Math.round(wallLinearFt * roomHeightFt) : 0;
    const dimensionParts = [
        roomMeta?.widthFeet && roomMeta?.depthFeet
            ? `${Number(roomMeta.widthFeet).toFixed(1).replace(/\.0$/, "")} x ${Number(roomMeta.depthFeet).toFixed(1).replace(/\.0$/, "")}${roomHeightFt > 0 ? ` x ${roomHeightFt.toFixed(1).replace(/\.0$/, "")}` : ""} pi`
            : "",
        floorAreaSqFt > 0 ? `Plancher: ${floorAreaSqFt} pi\u00B2` : "",
        wallSurfaceSqFt > 0 ? `Murs: ~${wallSurfaceSqFt} pi\u00B2` : ""
    ].filter(Boolean);

    if (dimensionParts.length > 0) {
        const dimText = `Mesures de la pi\u00E8ce: ${dimensionParts.join(" \u00B7 ")}`;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9);
        pdf.setTextColor(...palette.muted);
        pdfText(dimText, margin, cursorY);
        cursorY += 14;
    }

    /* ── Before / After comparison page ── */
    if (referenceImage?.imageData && renderImage?.imageData) {
        pdf.addPage();
        drawPageChrome("Avant / Après");
        cursorY = pageInnerTop;
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(16);
        pdf.setTextColor(...palette.ink);
        pdfText(language === "en" ? "Before / After" : "Avant / Après", margin, cursorY);
        cursorY += 22;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9);
        pdf.setTextColor(...palette.muted);
        pdfText(language === "en" ? "Source photo compared with the design projection after renovation." : "Photo source comparée à la projection de design après rénovation.", margin, cursorY);
        cursorY += 18;

        const baImageWidth = (pageWidth - (margin * 2) - 12) / 2;
        const baMaxHeight = 280;
        const beforeAspect = referenceImage.width && referenceImage.height ? (referenceImage.height / referenceImage.width) : 0.75;
        const afterAspect = renderImage.width && renderImage.height ? (renderImage.height / renderImage.width) : 0.75;
        const beforeHeight = Math.min(baImageWidth * beforeAspect, baMaxHeight);
        const afterHeight = Math.min(baImageWidth * afterAspect, baMaxHeight);
        const baRowHeight = Math.max(beforeHeight, afterHeight);

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        pdf.setTextColor(...palette.ink);
        pdfText(language === "en" ? "BEFORE" : "AVANT", margin, cursorY);
        pdfText(language === "en" ? "AFTER" : "APRÈS", margin + baImageWidth + 12, cursorY);
        cursorY += 14;
        pdf.addImage(referenceImage.imageData, referenceImage.format, margin, cursorY, baImageWidth, beforeHeight);
        pdf.addImage(renderImage.imageData, renderImage.format, margin + baImageWidth + 12, cursorY, baImageWidth, afterHeight);
        cursorY += baRowHeight + 16;

        if (dimensionParts.length > 0) {
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(9);
            pdf.setTextColor(...palette.muted);
            pdfText(`Dimensions: ${dimensionParts.join(" \u00B7 ")}`, margin, cursorY);
            cursorY += 14;
        }
    }

    /* ── Multi-view 3D renders page (front, top, right, hero) ── */
    const mvViewIds = ["front", "top", "right", "hero"];
    const mvAvailable = mvViewIds.filter((id) => multiViewImages[id]?.image?.imageData);
    if (mvAvailable.length >= 2) {
        pdf.addPage();
        drawPageChrome("Rendus 3D multi-vues");
        cursorY = pageInnerTop;
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(16);
        pdf.setTextColor(...palette.ink);
        pdfText(language === "en" ? "3D Multi-View Renders" : "Rendus 3D multi-vues", margin, cursorY);
        cursorY += 22;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9);
        pdf.setTextColor(...palette.muted);
        pdfText(language === "en" ? "Four viewpoints of the volumetric plan to validate proportions and layout." : "Quatre points de vue du plan volumétrique pour valider les proportions et l'aménagement.", margin, cursorY);
        cursorY += 18;

        const mvCols = 2;
        const mvGap = 12;
        const mvCellWidth = (pageWidth - (margin * 2) - mvGap) / mvCols;
        const mvCellHeight = mvCellWidth * 0.75;
        const mvLabelHeight = 16;

        mvAvailable.forEach((viewId, index) => {
            const col = index % mvCols;
            const row = Math.floor(index / mvCols);
            const cellX = margin + (col * (mvCellWidth + mvGap));
            const cellY = cursorY + (row * (mvCellHeight + mvLabelHeight + mvGap));
            const entry = multiViewImages[viewId];
            const img = entry.image;
            const aspect = img.width && img.height ? (img.height / img.width) : 0.75;
            const imgHeight = Math.min(mvCellWidth * aspect, mvCellHeight);

            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(9);
            pdf.setTextColor(...palette.ink);
            pdfText(entry.label, cellX, cellY);
            pdf.addImage(img.imageData, img.format, cellX, cellY + mvLabelHeight, mvCellWidth, imgHeight);
        });

        const mvRows = Math.ceil(mvAvailable.length / mvCols);
        cursorY += mvRows * (mvCellHeight + mvLabelHeight + mvGap) + 10;

        if (dimensionParts.length > 0) {
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(9);
            pdf.setTextColor(...palette.muted);
            pdfText(`Dimensions: ${dimensionParts.join(" \u00B7 ")}`, margin, cursorY);
            cursorY += 14;
        }
    }

    const briefFiltered = String(brief || "").split(/\n+/).filter((line) => {
        const trimmed = line.trim();
        if (/^S\u00E9lections principales\s*:/i.test(trimmed) || /^Key selections\s*:/i.test(trimmed)) { return false; }
        if (/^Mat\u00E9riaux visibles sur la derni\u00E8re image g\u00E9n\u00E9r\u00E9e\s*:/i.test(trimmed) || /^Visible materials on the latest generated image\s*:/i.test(trimmed)) { return false; }
        return true;
    }).join("\n");

    drawWrappedPanelText({
        title: "Brief rénovation",
        lines: splitPdfText(briefFiltered, pageWidth - (margin * 2) - 28, { fontSize: 10 }),
        sectionLabel: "Présentation",
        fillColor: [249, 250, 253],
        textColor: palette.muted
    });

    const contentWidth = pageWidth - (margin * 2);
    const budgetSummaryItems = isModificationPresentation
        ? [
            {
                label: "Ajustements estimés",
                value: `${formatCurrency(estimate.low)} à ${formatCurrency(estimate.high)} CAD`,
                fillColor: [237, 243, 252],
                accentColor: [34, 74, 140]
            },
            {
                label: "Point médian indicatif",
                value: `${formatCurrency(estimate.mid)} CAD`,
                fillColor: [245, 247, 250],
                accentColor: [80, 96, 122]
            },
            {
                label: "Budget cible avant taxes",
                value: `${formatCurrency(preTaxClientBudget)} CAD`,
                fillColor: [244, 248, 243],
                accentColor: [46, 109, 78]
            },
            {
                label: "Total indicatif avec taxes",
                value: `${formatCurrency(totalWithTax)} CAD`,
                fillColor: [251, 246, 237],
                accentColor: [145, 96, 20]
            }
        ]
        : [
            {
                label: clientBudgetScenario.isPrecise ? "Budget partagé confirmé" : "Budget partagé conseillé",
                value: clientBudgetScenario.isPrecise
                    ? `${formatCurrency(clientBudgetScenario.target || clientBudgetScenario.mid || clientBudgetScenario.high)} CAD`
                    : `${formatCurrency(clientBudgetScenario.low)} à ${formatCurrency(clientBudgetScenario.high)} CAD`,
                fillColor: [237, 243, 252],
                accentColor: [34, 74, 140]
            },
            {
                label: "Budget cible avant taxes",
                value: clientBudgetDisplayValue,
                fillColor: [244, 248, 243],
                accentColor: [46, 109, 78]
            },
            {
                label: "Total indicatif avec taxes",
                value: totalWithTaxDisplayValue,
                fillColor: [251, 246, 237],
                accentColor: [145, 96, 20]
            }
        ];
    const budgetReferenceRows = [
        {
            label: "Portée active",
            value: estimate.scopeLabel || `${roomLabel} • ${presentationLabel}`
        },
        estimate.requestText ? {
            label: "Demande active",
            value: estimate.requestText
        } : null,
        estimate.profileLabel ? {
            label: "Profil appliqué",
            value: estimate.profileLabel
        } : null,
        estimate.clientTerms?.timeline ? {
            label: "Délais indicatifs",
            value: estimate.clientTerms.timeline
        } : null,
        {
            label: "Taxes estimées",
            value: taxDisplayValue
        }
    ].filter(Boolean);
    const budgetReferenceValueWidth = contentWidth - 28;
    const budgetReferenceRowsWithLayout = budgetReferenceRows.map((row) => {
        const labelLines = splitPdfText(row.label.toUpperCase(), budgetReferenceValueWidth, { fontSize: 9 });
        const valueLines = splitPdfText(row.value, budgetReferenceValueWidth, { fontSize: 10 });
        const rowHeight = 10 + (labelLines.length * 10) + 4 + (valueLines.length * 11) + 10;

        return {
            ...row,
            labelLines,
            valueLines,
            rowHeight
        };
    });
    const budgetReferenceBoxHeight = budgetReferenceRowsWithLayout.reduce((sum, row) => sum + row.rowHeight, 0) + 12;
    const cardGap = 12;
    const cardWidth = (contentWidth - cardGap) / 2;
    const cardContentWidth = cardWidth - 30;
    const budgetSummaryItemsWithLayout = budgetSummaryItems.map((item) => {
        const labelLines = splitPdfText(item.label.toUpperCase(), cardContentWidth, { fontSize: 9 });
        const valueLines = splitPdfText(item.value, cardContentWidth, { fontSize: 14 });
        const cardHeight = 16 + (labelLines.length * 10) + 8 + (valueLines.length * 16) + 14;

        return {
            ...item,
            labelLines,
            valueLines,
            cardHeight
        };
    });
    const firstRowHeight = Math.max(...budgetSummaryItemsWithLayout.slice(0, 2).map((item) => item.cardHeight));
    const secondRowHeight = Math.max(...budgetSummaryItemsWithLayout.slice(2, 4).map((item) => item.cardHeight));
    const cardSectionHeight = firstRowHeight + cardGap + secondRowHeight;
    const budgetSectionSubtitle = isModificationPresentation
        ? "Vue condensée de la demande active, des postes modifiés et du total indicatif avant validation finale."
        : "Vue condensée du budget partagé, de la plage détaillée et du total estimatif pour la présentation partagée.";
    const budgetSectionHeight = budgetReferenceBoxHeight + 16 + cardSectionHeight + 20;

    ensurePdfSectionSpace(
        budgetSectionHeight,
        isModificationPresentation ? "Synthèse des ajustements" : "Synthèse budgétaire",
        budgetSectionSubtitle
    );
    drawSectionHeader(
        isModificationPresentation ? "Synthèse des ajustements" : "Synthèse budgétaire",
        budgetSectionSubtitle
    );
    drawPanel(margin, cursorY, contentWidth, budgetReferenceBoxHeight);
    let infoRowY = cursorY + 16;

    budgetReferenceRowsWithLayout.forEach((row, index) => {
        const rowTopY = infoRowY;

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        pdf.setTextColor(34, 56, 92);
        pdfText(row.labelLines, margin + 14, rowTopY);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(10);
        pdf.setTextColor(39, 49, 66);
        pdfText(row.valueLines, margin + 14, rowTopY + (row.labelLines.length * 10) + 4);

        if (index < budgetReferenceRowsWithLayout.length - 1) {
            const dividerY = rowTopY + row.rowHeight - 4;
            pdf.setDrawColor(228, 233, 242);
            pdf.line(margin + 14, dividerY, pageWidth - margin - 14, dividerY);
        }

        infoRowY += row.rowHeight;
    });
    cursorY += budgetReferenceBoxHeight + 16;

    budgetSummaryItemsWithLayout.forEach((item, index) => {
        const isRightColumn = index % 2 === 1;
        const rowIndex = Math.floor(index / 2);
        const rowOffset = rowIndex === 0 ? 0 : firstRowHeight + cardGap;
        const cardX = margin + (isRightColumn ? cardWidth + cardGap : 0);
        const cardY = cursorY + rowOffset;

        pdf.setFillColor(...item.fillColor);
        pdf.setDrawColor(220, 226, 236);
        pdf.roundedRect(cardX, cardY, cardWidth, item.cardHeight, 10, 10, "FD");
        pdf.setFillColor(...item.accentColor);
        pdf.roundedRect(cardX, cardY, 6, item.cardHeight, 6, 6, "F");
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        pdf.setTextColor(60, 74, 98);
        pdfText(item.labelLines, cardX + 18, cardY + 18);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(14);
        pdf.setTextColor(12, 32, 64);
        pdfText(item.valueLines, cardX + 18, cardY + 18 + (item.labelLines.length * 10) + 8);
    });
    cursorY += cardSectionHeight + 20;



    if (pdfClientPresentationSections.length > 0) {
        const presentationSectionLabel = isModificationPresentation ? "Travaux prévus" : "Portée des travaux";
        const presentationSubtitle = isModificationPresentation
            ? "Description client des ajustements prévus, sans ventilation monétaire ligne par ligne."
            : "Rénovation incluant les travaux, matériaux et installations couverts par ce dossier.";

        ensurePdfSectionSpace(80, presentationSectionLabel, presentationSubtitle);
        drawSectionHeader(presentationSectionLabel, presentationSubtitle);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(10);

        pdfClientPresentationSections.forEach((section) => {
            drawWrappedPanelText({
                title: section.title,
                lines: buildClientPresentationPanelLines(section),
                sectionLabel: presentationSectionLabel,
                fillColor: section.kind === "execution-narrative" ? [244, 248, 243] : [250, 251, 253],
                accentColor: section.kind === "execution-narrative" ? palette.success : palette.accent,
                textColor: palette.muted
            });
        });

        pdf.setFont("helvetica", "normal");
    }

    const hasPricingRows = Array.isArray(contractorPricingRows) && contractorPricingRows.length > 0;
    const detailedMaterialItems = Array.isArray(estimate?.materialItems) ? estimate.materialItems.filter((i) => i?.label) : [];
    const detailedLaborItems = Array.isArray(estimate?.laborItems) ? estimate.laborItems.filter((i) => i?.label) : [];
    const detailedTaskBreakdown = Array.isArray(estimate?.taskBreakdown) ? estimate.taskBreakdown.filter((t) => t?.label && t?.kind !== "material") : [];
    const detailedMaterialTaskBreakdown = Array.isArray(estimate?.taskBreakdown) ? estimate.taskBreakdown.filter((t) => t?.label && t?.kind === "material") : [];

    if (hasPricingRows && pdfPricingMode !== "client") {
        const pricingTableWidth = pageWidth - (margin * 2);

        let pricingTotal = 0;
        let laborSubtotal = 0;
        let materialsSubtotal = 0;
        let accessoiresSubtotal = 0;
        contractorPricingRows.forEach((row) => {
            const amount = Number(row.exactAmount || 0);
            pricingTotal += amount;
            const rowCategoryType = row.categoryType || "labor";
            if (rowCategoryType === "accessoires") { accessoiresSubtotal += amount; }
            else if (rowCategoryType === "materials") { materialsSubtotal += amount; }
            else { laborSubtotal += amount; }
        });

        const scenarioBudget = Math.round(clientBudgetScenario.target || clientBudgetScenario.mid || clientBudgetScenario.high || 0);
        if (scenarioBudget > 0 && pricingTotal > 0 && Math.abs(pricingTotal - scenarioBudget) / scenarioBudget > 0.15) {
            const correctionScale = scenarioBudget / pricingTotal;
            laborSubtotal = Math.round(laborSubtotal * correctionScale);
            materialsSubtotal = Math.round(materialsSubtotal * correctionScale);
            accessoiresSubtotal = Math.round(accessoiresSubtotal * correctionScale);
            pricingTotal = laborSubtotal + materialsSubtotal + accessoiresSubtotal;
        }

        const isDetailedMode = pdfPricingMode === "detailed";

        if (isDetailedMode) {
            const pricingSectionLabel = "Ventilation budgétaire poste par poste";
            const pricingSubtitle = "Montants confirmés par l'entrepreneur pour chaque poste du dossier.";
            ensurePdfSectionSpace(80, pricingSectionLabel, pricingSubtitle);
            drawSectionHeader(pricingSectionLabel, pricingSubtitle);
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(9);

            const pricingColWidths = [pricingTableWidth * 0.55, pricingTableWidth * 0.27, pricingTableWidth * 0.18];
            const pricingRowBaseHeight = 20;

            const pricingHeaderY = cursorY;
            pdf.setFillColor(230, 236, 245);
            pdf.rect(margin, pricingHeaderY, pricingTableWidth, pricingRowBaseHeight, "F");
            pdf.setDrawColor(190, 200, 216);
            pdf.rect(margin, pricingHeaderY, pricingTableWidth, pricingRowBaseHeight);
            pdf.line(margin + pricingColWidths[0], pricingHeaderY, margin + pricingColWidths[0], pricingHeaderY + pricingRowBaseHeight);
            pdf.line(margin + pricingColWidths[0] + pricingColWidths[1], pricingHeaderY, margin + pricingColWidths[0] + pricingColWidths[1], pricingHeaderY + pricingRowBaseHeight);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(9);
            pdfText("Poste", margin + 6, pricingHeaderY + 14);
            pdfText("Note", margin + pricingColWidths[0] + 6, pricingHeaderY + 14);
            pdfText("Montant", margin + pricingColWidths[0] + pricingColWidths[1] + 6, pricingHeaderY + 14);
            cursorY += pricingRowBaseHeight;
            pdf.setFont("helvetica", "normal");

            contractorPricingRows.forEach((row) => {
                const displayLabel = String(row.labelOverride || row.label || "").trim();
                const displayNote = String(row.noteOverride || row.note || "").trim();
                const amount = Number(row.exactAmount || 0);
                const labelLines = splitPdfText(displayLabel, pricingColWidths[0] - 12, { fontSize: 9 });
                const noteLines = displayNote ? splitPdfText(displayNote, pricingColWidths[1] - 12, { fontSize: 9 }) : [];
                const amountText = amount > 0 ? `${formatCurrency(amount)} $` : "-";
                const rowLineCount = Math.max(labelLines.length, noteLines.length, 1);
                const rowH = Math.max(pricingRowBaseHeight, rowLineCount * 12 + 8);

                ensurePdfSpace(rowH + 4, pricingSectionLabel);
                pdf.setDrawColor(218, 225, 236);
                pdf.rect(margin, cursorY, pricingTableWidth, rowH);
                pdf.line(margin + pricingColWidths[0], cursorY, margin + pricingColWidths[0], cursorY + rowH);
                pdf.line(margin + pricingColWidths[0] + pricingColWidths[1], cursorY, margin + pricingColWidths[0] + pricingColWidths[1], cursorY + rowH);
                pdf.setTextColor(...palette.ink);
                pdfText(labelLines, margin + 6, cursorY + 13);
                pdf.setTextColor(...palette.muted);
                if (noteLines.length > 0) { pdfText(noteLines, margin + pricingColWidths[0] + 6, cursorY + 13); }
                pdf.setTextColor(...palette.accent);
                pdfText(amountText, margin + pricingColWidths[0] + pricingColWidths[1] + 6, cursorY + 13);
                pdf.setTextColor(...palette.ink);
                cursorY += rowH;
            });

            const subtotalRowH = 18;
            const subtotalBuckets = [
                { label: "Main-d'oeuvre", amount: laborSubtotal },
                { label: "Matériaux", amount: materialsSubtotal },
                { label: "Appareils et accessoires", amount: accessoiresSubtotal }
            ].filter((bucket) => bucket.amount > 0);

            if (subtotalBuckets.length > 1) {
                ensurePdfSpace((subtotalBuckets.length * subtotalRowH) + 4, pricingSectionLabel);
                subtotalBuckets.forEach((bucket) => {
                    pdf.setFillColor(244, 247, 252);
                    pdf.rect(margin, cursorY, pricingTableWidth, subtotalRowH, "F");
                    pdf.setDrawColor(210, 218, 230);
                    pdf.rect(margin, cursorY, pricingTableWidth, subtotalRowH);
                    pdf.setFont("helvetica", "normal");
                    pdf.setFontSize(8.5);
                    pdf.setTextColor(...palette.muted);
                    pdfText(bucket.label, margin + 6, cursorY + 13);
                    pdf.setTextColor(...palette.ink);
                    pdfText(`${formatCurrency(bucket.amount)} $`, margin + pricingTableWidth - 80, cursorY + 13);
                    cursorY += subtotalRowH;
                });
            }
        } else {
            const pricingSectionLabel = "Sommaire budgétaire";
            const pricingSubtitle = "Répartition du budget par catégorie de travaux.";
            ensurePdfSectionSpace(80, pricingSectionLabel, pricingSubtitle);
            drawSectionHeader(pricingSectionLabel, pricingSubtitle);
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(9);

            const groupedColWidths = [pricingTableWidth * 0.70, pricingTableWidth * 0.30];
            const groupedRowH = 28;

            const groupedHeaderY = cursorY;
            pdf.setFillColor(230, 236, 245);
            pdf.rect(margin, groupedHeaderY, pricingTableWidth, 20, "F");
            pdf.setDrawColor(190, 200, 216);
            pdf.rect(margin, groupedHeaderY, pricingTableWidth, 20);
            pdf.line(margin + groupedColWidths[0], groupedHeaderY, margin + groupedColWidths[0], groupedHeaderY + 20);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(9);
            pdfText("Catégorie", margin + 6, groupedHeaderY + 14);
            pdfText("Montant", margin + groupedColWidths[0] + 6, groupedHeaderY + 14);
            cursorY += 20;
            pdf.setFont("helvetica", "normal");

            const groupedBuckets = [
                { label: "Main-d'œuvre", amount: laborSubtotal },
                { label: "Matériaux", amount: materialsSubtotal },
                { label: "Appareils et accessoires", amount: accessoiresSubtotal }
            ].filter((bucket) => bucket.amount > 0);

            groupedBuckets.forEach((bucket) => {
                ensurePdfSpace(groupedRowH + 4, pricingSectionLabel);
                pdf.setDrawColor(218, 225, 236);
                pdf.rect(margin, cursorY, pricingTableWidth, groupedRowH);
                pdf.line(margin + groupedColWidths[0], cursorY, margin + groupedColWidths[0], cursorY + groupedRowH);
                pdf.setFont("helvetica", "normal");
                pdf.setFontSize(10);
                pdf.setTextColor(...palette.ink);
                pdfText(bucket.label, margin + 6, cursorY + 18);
                pdf.setTextColor(...palette.accent);
                pdf.setFont("helvetica", "bold");
                pdfText(`${formatCurrency(bucket.amount)} $`, margin + groupedColWidths[0] + 6, cursorY + 18);
                pdf.setTextColor(...palette.ink);
                pdf.setFont("helvetica", "normal");
                cursorY += groupedRowH;
            });
        }

        const totalRowH = 22;
        const totalSectionLabel = isDetailedMode ? "Ventilation budgétaire poste par poste" : "Sommaire budgétaire";
        ensurePdfSpace(totalRowH + 4, totalSectionLabel);
        pdf.setFillColor(237, 243, 252);
        pdf.rect(margin, cursorY, pricingTableWidth, totalRowH, "F");
        pdf.setDrawColor(190, 200, 216);
        pdf.rect(margin, cursorY, pricingTableWidth, totalRowH);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        pdf.setTextColor(...palette.ink);
        pdfText("TOTAL DU PROJET", margin + 6, cursorY + 15);
        pdf.setTextColor(...palette.accent);
        pdfText(`${formatCurrency(pricingTotal)} $`, margin + pricingTableWidth - 80, cursorY + 15);
        pdf.setTextColor(...palette.ink);
        pdf.setFont("helvetica", "normal");
        cursorY += totalRowH;

        const optionB = contractorPricingOptionB;
        const optionBAmount = Number.parseFloat(String(optionB?.amount || "").replace(/[^\d.,]/g, "").replace(",", "."));
        const optionBEnabled = optionB?.enabled && String(optionB?.label || "").trim().length > 0 && Number.isFinite(optionBAmount) && optionBAmount > 0;

        if (optionBEnabled) {
            cursorY += 14;
            const optionSectionLabel = "Options";
            ensurePdfSpace(100, optionSectionLabel);

            const optALabel = "Option A — Portée standard";
            const optBLabel = `Option B — ${String(optionB.label).trim()}`;
            const optBDesc = String(optionB.description || "").trim();
            const optBoxWidth = (pricingTableWidth - 12) / 2;
            const optBDescLines = optBDesc ? splitPdfText(optBDesc, optBoxWidth - 28, { fontSize: 9 }) : [];
            const optBoxHeight = Math.max(70, 50 + (optBDescLines.length * 11));

            drawAccentPanel(margin, cursorY, optBoxWidth, optBoxHeight, [244, 248, 243], palette.success);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(10);
            pdf.setTextColor(...palette.ink);
            pdfText(optALabel, margin + 16, cursorY + 20);
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(9);
            pdf.setTextColor(...palette.muted);
            pdfText("Portée décrite dans ce dossier.", margin + 16, cursorY + 35);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(14);
            pdf.setTextColor(...palette.accent);
            pdfText(`${formatCurrency(pricingTotal)} $`, margin + 16, cursorY + 55);

            const optBX = margin + optBoxWidth + 12;
            drawAccentPanel(optBX, cursorY, optBoxWidth, optBoxHeight, [251, 246, 237], palette.warm);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(10);
            pdf.setTextColor(...palette.ink);
            const optBLabelLines = splitPdfText(optBLabel, optBoxWidth - 28, { fontSize: 10 });
            pdfText(optBLabelLines, optBX + 16, cursorY + 20);
            const optBLabelHeight = optBLabelLines.length * 12;
            if (optBDescLines.length > 0) {
                pdf.setFont("helvetica", "normal");
                pdf.setFontSize(9);
                pdf.setTextColor(...palette.muted);
                pdfText(optBDescLines, optBX + 16, cursorY + 20 + optBLabelHeight + 4);
            }
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(14);
            pdf.setTextColor(...palette.warm);
            pdfText(`${formatCurrency(Math.round(optionBAmount))} $`, optBX + 16, cursorY + optBoxHeight - 14);

            pdf.setTextColor(...palette.ink);
            pdf.setFont("helvetica", "normal");
            cursorY += optBoxHeight;
        }

        cursorY += 16;
    }

    if (pdfPricingMode !== "client" && !hasPricingRows && detailedMaterialItems.length > 0) {
        const detailSectionLabel = "Détail des matériaux";
        const detailSubtitle = "Ventilation détaillée des postes matériaux avec fourchette de coût estimée.";
        ensurePdfSectionSpace(80, detailSectionLabel, detailSubtitle);
        drawSectionHeader(detailSectionLabel, detailSubtitle);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9);

        const detailTableWidth = pageWidth - (margin * 2);
        const detailColWidths = [detailTableWidth * 0.52, detailTableWidth * 0.28, detailTableWidth * 0.20];
        const detailRowBaseHeight = 20;

        const detailHeaderY = cursorY;
        pdf.setFillColor(230, 236, 245);
        pdf.rect(margin, detailHeaderY, detailTableWidth, detailRowBaseHeight, "F");
        pdf.setDrawColor(190, 200, 216);
        pdf.rect(margin, detailHeaderY, detailTableWidth, detailRowBaseHeight);
        pdf.line(margin + detailColWidths[0], detailHeaderY, margin + detailColWidths[0], detailHeaderY + detailRowBaseHeight);
        pdf.line(margin + detailColWidths[0] + detailColWidths[1], detailHeaderY, margin + detailColWidths[0] + detailColWidths[1], detailHeaderY + detailRowBaseHeight);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        pdfText("Poste", margin + 6, detailHeaderY + 14);
        pdfText("Note", margin + detailColWidths[0] + 6, detailHeaderY + 14);
        pdfText("Fourchette", margin + detailColWidths[0] + detailColWidths[1] + 6, detailHeaderY + 14);
        cursorY += detailRowBaseHeight;
        pdf.setFont("helvetica", "normal");

        detailedMaterialItems.forEach((item) => {
            const labelLines = splitPdfText(String(item.label || ""), detailColWidths[0] - 12, { fontSize: 9 });
            const noteLines = item.note ? splitPdfText(String(item.note), detailColWidths[1] - 12, { fontSize: 9 }) : [];
            const rangeLine = (Number(item.low || 0) > 0 || Number(item.high || 0) > 0)
                ? `${formatCurrency(item.low || 0)} - ${formatCurrency(item.high || 0)}`
                : "";
            const rowLineCount = Math.max(labelLines.length, noteLines.length, 1);
            const rowH = Math.max(detailRowBaseHeight, rowLineCount * 12 + 8);

            ensurePdfSpace(rowH + 4, detailSectionLabel);
            pdf.setDrawColor(218, 225, 236);
            pdf.rect(margin, cursorY, detailTableWidth, rowH);
            pdf.line(margin + detailColWidths[0], cursorY, margin + detailColWidths[0], cursorY + rowH);
            pdf.line(margin + detailColWidths[0] + detailColWidths[1], cursorY, margin + detailColWidths[0] + detailColWidths[1], cursorY + rowH);
            pdf.setTextColor(...palette.ink);
            pdfText(labelLines, margin + 6, cursorY + 13);
            pdf.setTextColor(...palette.muted);
            if (noteLines.length > 0) { pdfText(noteLines, margin + detailColWidths[0] + 6, cursorY + 13); }
            pdf.setTextColor(...palette.accent);
            if (rangeLine) { pdfText(rangeLine, margin + detailColWidths[0] + detailColWidths[1] + 6, cursorY + 13); }
            pdf.setTextColor(...palette.ink);
            cursorY += rowH;
        });

        if (estimate?.materialTotals) {
            const totalRowH = 22;
            ensurePdfSpace(totalRowH + 4, detailSectionLabel);
            pdf.setFillColor(237, 243, 252);
            pdf.rect(margin, cursorY, detailTableWidth, totalRowH, "F");
            pdf.setDrawColor(190, 200, 216);
            pdf.rect(margin, cursorY, detailTableWidth, totalRowH);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(9);
            pdf.setTextColor(...palette.ink);
            pdfText("Total matériaux", margin + 6, cursorY + 15);
            pdf.setTextColor(...palette.accent);
            pdfText(`${formatCurrency(estimate.materialTotals.low || 0)} - ${formatCurrency(estimate.materialTotals.high || 0)} CAD`, margin + detailColWidths[0] + detailColWidths[1] + 6, cursorY + 15);
            pdf.setTextColor(...palette.ink);
            pdf.setFont("helvetica", "normal");
            cursorY += totalRowH;
        }
        cursorY += 16;
    }

    if (pdfPricingMode !== "client" && !hasPricingRows && detailedLaborItems.length > 0) {
        const laborSectionLabel = "Détail de la main-d'oeuvre";
        const laborSubtitle = "Ventilation détaillée des postes de main-d'oeuvre avec fourchette de coût estimée.";
        ensurePdfSectionSpace(80, laborSectionLabel, laborSubtitle);
        drawSectionHeader(laborSectionLabel, laborSubtitle);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9);

        const laborTableWidth = pageWidth - (margin * 2);
        const laborColWidths = [laborTableWidth * 0.52, laborTableWidth * 0.28, laborTableWidth * 0.20];
        const laborRowBaseHeight = 20;

        const laborHeaderY = cursorY;
        pdf.setFillColor(230, 236, 245);
        pdf.rect(margin, laborHeaderY, laborTableWidth, laborRowBaseHeight, "F");
        pdf.setDrawColor(190, 200, 216);
        pdf.rect(margin, laborHeaderY, laborTableWidth, laborRowBaseHeight);
        pdf.line(margin + laborColWidths[0], laborHeaderY, margin + laborColWidths[0], laborHeaderY + laborRowBaseHeight);
        pdf.line(margin + laborColWidths[0] + laborColWidths[1], laborHeaderY, margin + laborColWidths[0] + laborColWidths[1], laborHeaderY + laborRowBaseHeight);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        pdfText("Poste", margin + 6, laborHeaderY + 14);
        pdfText("Note", margin + laborColWidths[0] + 6, laborHeaderY + 14);
        pdfText("Fourchette", margin + laborColWidths[0] + laborColWidths[1] + 6, laborHeaderY + 14);
        cursorY += laborRowBaseHeight;
        pdf.setFont("helvetica", "normal");

        detailedLaborItems.forEach((item) => {
            const labelLines = splitPdfText(String(item.label || ""), laborColWidths[0] - 12, { fontSize: 9 });
            const noteLines = item.note ? splitPdfText(String(item.note), laborColWidths[1] - 12, { fontSize: 9 }) : [];
            const rangeLine = (Number(item.low || 0) > 0 || Number(item.high || 0) > 0)
                ? `${formatCurrency(item.low || 0)} - ${formatCurrency(item.high || 0)}`
                : "";
            const rowLineCount = Math.max(labelLines.length, noteLines.length, 1);
            const rowH = Math.max(laborRowBaseHeight, rowLineCount * 12 + 8);

            ensurePdfSpace(rowH + 4, laborSectionLabel);
            pdf.setDrawColor(218, 225, 236);
            pdf.rect(margin, cursorY, laborTableWidth, rowH);
            pdf.line(margin + laborColWidths[0], cursorY, margin + laborColWidths[0], cursorY + rowH);
            pdf.line(margin + laborColWidths[0] + laborColWidths[1], cursorY, margin + laborColWidths[0] + laborColWidths[1], cursorY + rowH);
            pdf.setTextColor(...palette.ink);
            pdfText(labelLines, margin + 6, cursorY + 13);
            pdf.setTextColor(...palette.muted);
            if (noteLines.length > 0) { pdfText(noteLines, margin + laborColWidths[0] + 6, cursorY + 13); }
            pdf.setTextColor(...palette.accent);
            if (rangeLine) { pdfText(rangeLine, margin + laborColWidths[0] + laborColWidths[1] + 6, cursorY + 13); }
            pdf.setTextColor(...palette.ink);
            cursorY += rowH;
        });

        if (estimate?.laborTotals) {
            const totalRowH = 22;
            ensurePdfSpace(totalRowH + 4, laborSectionLabel);
            pdf.setFillColor(237, 243, 252);
            pdf.rect(margin, cursorY, laborTableWidth, totalRowH, "F");
            pdf.setDrawColor(190, 200, 216);
            pdf.rect(margin, cursorY, laborTableWidth, totalRowH);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(9);
            pdf.setTextColor(...palette.ink);
            pdfText("Total main-d'oeuvre", margin + 6, cursorY + 15);
            pdf.setTextColor(...palette.accent);
            pdfText(`${formatCurrency(estimate.laborTotals.low || 0)} - ${formatCurrency(estimate.laborTotals.high || 0)} CAD`, margin + laborColWidths[0] + laborColWidths[1] + 6, cursorY + 15);
            pdf.setTextColor(...palette.ink);
            pdf.setFont("helvetica", "normal");
            cursorY += totalRowH;
        }
        cursorY += 16;
    }

    const enrichedBoardItems = (Array.isArray(boardItems) ? boardItems : []).filter((item) => {
        const name = String(item?.categoryName || "").trim();
        const hasContent = name.length > 0
            && (String(item?.trackedTitle || "").trim().length > 0
                || String(item?.trackedMerchant || "").trim().length > 0
                || String(item?.trackedPrice || "").trim().length > 0
                || String(item?.value || "").trim().length > 0);
        return hasContent;
    });

    if (enrichedBoardItems.length > 0) {
        const boardSectionLabel = "Planche des matériaux";
        const boardSubtitle = "Sélections de produits, fournisseurs et prix unitaires rattachés à ce projet.";
        ensurePdfSectionSpace(80, boardSectionLabel, boardSubtitle);
        drawSectionHeader(boardSectionLabel, boardSubtitle);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9);

        const boardTableWidth = pageWidth - (margin * 2);
        const boardColWidths = [boardTableWidth * 0.24, boardTableWidth * 0.32, boardTableWidth * 0.24, boardTableWidth * 0.20];
        const boardRowBaseHeight = 20;

        const boardHeaderY = cursorY;
        pdf.setFillColor(230, 236, 245);
        pdf.rect(margin, boardHeaderY, boardTableWidth, boardRowBaseHeight, "F");
        pdf.setDrawColor(190, 200, 216);
        pdf.rect(margin, boardHeaderY, boardTableWidth, boardRowBaseHeight);
        pdf.line(margin + boardColWidths[0], boardHeaderY, margin + boardColWidths[0], boardHeaderY + boardRowBaseHeight);
        pdf.line(margin + boardColWidths[0] + boardColWidths[1], boardHeaderY, margin + boardColWidths[0] + boardColWidths[1], boardHeaderY + boardRowBaseHeight);
        pdf.line(margin + boardColWidths[0] + boardColWidths[1] + boardColWidths[2], boardHeaderY, margin + boardColWidths[0] + boardColWidths[1] + boardColWidths[2], boardHeaderY + boardRowBaseHeight);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        pdfText("Catégorie", margin + 6, boardHeaderY + 14);
        pdfText("Produit", margin + boardColWidths[0] + 6, boardHeaderY + 14);
        pdfText("Marchand", margin + boardColWidths[0] + boardColWidths[1] + 6, boardHeaderY + 14);
        pdfText("Prix", margin + boardColWidths[0] + boardColWidths[1] + boardColWidths[2] + 6, boardHeaderY + 14);
        cursorY += boardRowBaseHeight;
        pdf.setFont("helvetica", "normal");

        let boardLinkedTotal = 0;

        enrichedBoardItems.forEach((item) => {
            const category = String(item.categoryName || "").trim();
            const product = String(item.trackedTitle || item.value || "").trim();
            const merchant = String(item.trackedMerchant || "").trim();
            const price = String(item.trackedPrice || "").trim();
            const sourceUrl = String(item.trackedSourceUrl || "").trim();
            const merchantLine = merchant || (sourceUrl ? sourceUrl.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0] : "");
            const categoryLines = splitPdfText(category, boardColWidths[0] - 12, { fontSize: 9 });
            const productLines = splitPdfText(product, boardColWidths[1] - 12, { fontSize: 9 });
            const merchantLines = splitPdfText(merchantLine, boardColWidths[2] - 12, { fontSize: 9 });
            const rowLineCount = Math.max(categoryLines.length, productLines.length, merchantLines.length, 1);
            const rowH = Math.max(boardRowBaseHeight, rowLineCount * 12 + 8);

            ensurePdfSpace(rowH + 4, boardSectionLabel);
            pdf.setDrawColor(218, 225, 236);
            pdf.rect(margin, cursorY, boardTableWidth, rowH);
            pdf.line(margin + boardColWidths[0], cursorY, margin + boardColWidths[0], cursorY + rowH);
            pdf.line(margin + boardColWidths[0] + boardColWidths[1], cursorY, margin + boardColWidths[0] + boardColWidths[1], cursorY + rowH);
            pdf.line(margin + boardColWidths[0] + boardColWidths[1] + boardColWidths[2], cursorY, margin + boardColWidths[0] + boardColWidths[1] + boardColWidths[2], cursorY + rowH);
            pdf.setFont("helvetica", "bold");
            pdf.setTextColor(...palette.ink);
            pdfText(categoryLines, margin + 6, cursorY + 13);
            pdf.setFont("helvetica", "normal");
            pdfText(productLines, margin + boardColWidths[0] + 6, cursorY + 13);
            pdf.setTextColor(...palette.muted);
            pdfText(merchantLines, margin + boardColWidths[0] + boardColWidths[1] + 6, cursorY + 13);
            pdf.setTextColor(...palette.accent);
            if (price) { pdfText(price, margin + boardColWidths[0] + boardColWidths[1] + boardColWidths[2] + 6, cursorY + 13); }
            pdf.setTextColor(...palette.ink);
            cursorY += rowH;

            const numericPrice = Number.parseFloat(String(price || "").replace(/[^\d.,]/g, "").replace(",", "."));
            if (Number.isFinite(numericPrice) && numericPrice > 0) { boardLinkedTotal += numericPrice; }
        });

        if (boardLinkedTotal > 0) {
            const totalRowH = 22;
            ensurePdfSpace(totalRowH + 4, boardSectionLabel);
            pdf.setFillColor(237, 243, 252);
            pdf.rect(margin, cursorY, boardTableWidth, totalRowH, "F");
            pdf.setDrawColor(190, 200, 216);
            pdf.rect(margin, cursorY, boardTableWidth, totalRowH);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(10);
            pdf.setTextColor(...palette.ink);
            pdfText("Total produits liés", margin + 6, cursorY + 15);
            pdf.setTextColor(...palette.accent);
            pdfText(`${formatCurrency(Math.round(boardLinkedTotal))} $`, margin + boardColWidths[0] + boardColWidths[1] + boardColWidths[2] + 6, cursorY + 15);
            pdf.setTextColor(...palette.ink);
            pdf.setFont("helvetica", "normal");
            cursorY += totalRowH;
        }

        cursorY += 16;
    }

    const paymentScheduleRows = typeof buildPaymentScheduleRows === "function"
        ? buildPaymentScheduleRows(preTaxClientBudget, estimate?.clientTerms)
        : [];

    if (Array.isArray(paymentScheduleRows) && paymentScheduleRows.length > 0) {
        const scheduleSectionLabel = "Échéancier de paiement";
        const scheduleSubtitle = `Répartition indicative des versements basée sur un montant de ${formatCurrency(preTaxClientBudget)} CAD avant taxes.`;
        ensurePdfSectionSpace(80, scheduleSectionLabel, scheduleSubtitle);
        drawSectionHeader(scheduleSectionLabel, scheduleSubtitle);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9);

        const scheduleTableWidth = pageWidth - (margin * 2);
        const scheduleColWidths = [scheduleTableWidth * 0.50, scheduleTableWidth * 0.20, scheduleTableWidth * 0.30];
        const scheduleRowH = 22;

        const scheduleHeaderY = cursorY;
        pdf.setFillColor(230, 236, 245);
        pdf.rect(margin, scheduleHeaderY, scheduleTableWidth, scheduleRowH, "F");
        pdf.setDrawColor(190, 200, 216);
        pdf.rect(margin, scheduleHeaderY, scheduleTableWidth, scheduleRowH);
        pdf.line(margin + scheduleColWidths[0], scheduleHeaderY, margin + scheduleColWidths[0], scheduleHeaderY + scheduleRowH);
        pdf.line(margin + scheduleColWidths[0] + scheduleColWidths[1], scheduleHeaderY, margin + scheduleColWidths[0] + scheduleColWidths[1], scheduleHeaderY + scheduleRowH);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        pdfText("Étape", margin + 6, scheduleHeaderY + 15);
        pdfText("%", margin + scheduleColWidths[0] + 6, scheduleHeaderY + 15);
        pdfText("Montant", margin + scheduleColWidths[0] + scheduleColWidths[1] + 6, scheduleHeaderY + 15);
        cursorY += scheduleRowH;
        pdf.setFont("helvetica", "normal");

        paymentScheduleRows.forEach((row) => {
            ensurePdfSpace(scheduleRowH + 4, scheduleSectionLabel);
            pdf.setDrawColor(218, 225, 236);
            pdf.rect(margin, cursorY, scheduleTableWidth, scheduleRowH);
            pdf.line(margin + scheduleColWidths[0], cursorY, margin + scheduleColWidths[0], cursorY + scheduleRowH);
            pdf.line(margin + scheduleColWidths[0] + scheduleColWidths[1], cursorY, margin + scheduleColWidths[0] + scheduleColWidths[1], cursorY + scheduleRowH);
            pdf.setTextColor(...palette.ink);
            pdfText(String(row.label || ""), margin + 6, cursorY + 15);
            pdf.setTextColor(...palette.muted);
            pdfText(`${row.percent} %`, margin + scheduleColWidths[0] + 6, cursorY + 15);
            pdf.setTextColor(...palette.accent);
            pdfText(`${formatCurrency(row.amount)} $`, margin + scheduleColWidths[0] + scheduleColWidths[1] + 6, cursorY + 15);
            pdf.setTextColor(...palette.ink);
            cursorY += scheduleRowH;
        });

        cursorY += 16;
    }

    if (detailedTaskBreakdown.length > 0) {
        const taskSectionLabel = "Étapes de travaux détaillées";
        const taskSubtitle = "Séquence des interventions prévues, avec corps de métier et étapes de réalisation.";
        ensurePdfSectionSpace(80, taskSectionLabel, taskSubtitle);
        drawSectionHeader(taskSectionLabel, taskSubtitle);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9);

        detailedTaskBreakdown.forEach((task, taskIndex) => {
            const taskLabel = String(task.label || "").trim();
            const tradeLabel = String(task.tradeLabel || "").trim();
            const stageLabel = String(task.stageLabel || "").trim();
            const taskNote = String(task.note || "").trim();
            const taskMeta = [tradeLabel, stageLabel].filter(Boolean).join(" • ");
            const taskTextParts = [taskLabel, taskMeta ? `(${taskMeta})` : "", taskNote].filter(Boolean);
            const taskText = taskTextParts.join(" — ");
            const contentWidth = pageWidth - (margin * 2) - 28;
            const taskLines = splitPdfText(taskText, contentWidth, { fontSize: 9 });
            const panelHeight = Math.max(28, taskLines.length * 12 + 16);

            ensurePdfSpace(panelHeight + 8, taskSectionLabel);
            const fillColor = task.hiddenWork ? [255, 249, 237] : [250, 251, 253];
            const accentColor = task.hiddenWork ? palette.warm : palette.accent;
            drawAccentPanel(margin, cursorY, pageWidth - (margin * 2), panelHeight, fillColor, accentColor);
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(9);
            pdf.setTextColor(...palette.ink);
            pdfText(`${taskIndex + 1}.`, margin + 10, cursorY + 14);
            pdfText(taskLines, margin + 28, cursorY + 14);
            pdf.setTextColor(...palette.ink);
            cursorY += panelHeight + 6;
        });

        cursorY += 10;
    }

    /* ── Legal disclaimer + social links ── */
    ensurePdfSpace(120, "Mentions");
    pdf.setDrawColor(...palette.line);
    pdf.line(margin, cursorY, pageWidth - margin, cursorY);
    cursorY += 14;
    pdf.setFont("helvetica", "italic");
    pdf.setFontSize(8);
    pdf.setTextColor(...palette.muted);
    const disclaimerText = language === "en"
        ? `This document is a renovation planning aid prepared with ${companyProfile.legalName}. The budget shown is indicative and must be validated by a licensed contractor following a site visit and detailed scope confirmation. It does not constitute a formal quote or binding estimate. Valid for ${companyProfile.quoteValidityDays} days from the issue date.`
        : `Ce document est un outil d'aide à la planification de rénovation préparé avec ${companyProfile.legalName}. Le budget indiqué est indicatif et doit être validé par un entrepreneur licencié suite à une visite de chantier et à la confirmation détaillée de la portée. Ce document ne constitue pas une soumission formelle ni un estimé exécutoire. Valide ${companyProfile.quoteValidityDays} jours à compter de la date d'émission.`;
    const disclaimerLines = splitPdfText(disclaimerText, pageWidth - (margin * 2), { fontSize: 8 });
    disclaimerLines.forEach((line) => {
        pdfText(line, margin, cursorY);
        cursorY += 10;
    });
    cursorY += 6;

    const socialLinks = [
        companyProfile.facebook ? `Facebook: ${companyProfile.facebook}` : "",
        companyProfile.instagram ? `Instagram: ${companyProfile.instagram}` : "",
        companyProfile.tiktok ? `TikTok: ${companyProfile.tiktok}` : "",
        companyProfile.youtube ? `YouTube: ${companyProfile.youtube}` : "",
        companyProfile.website ? `Web: ${companyProfile.website}` : ""
    ].filter(Boolean);
    if (socialLinks.length > 0) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7);
        pdfText(socialLinks.join(" \u2022 "), margin, cursorY);
        cursorY += 12;
    }


    // ─── Photos du projet section (FORCÉE pour debug) ─────────────
    // Affiche TOUJOURS la section, même sans lien ni photo, pour debug
    const hasGalleryQr = typeof shareLinkUrl === "string" && shareLinkUrl.trim().length > 0;
    // DEBUG: forcer affichage
    if (true) {
            // DEBUG: texte visible pour vérifier l'exécution du code
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(12);
            pdf.setTextColor(186, 26, 26);
            pdf.text("[DEBUG: PDF photos section called]", margin, cursorY);
            cursorY += 18;
        // Section header
        ensurePdfSectionSpace(180, "Photos du projet");
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(16);
        pdf.setTextColor(...palette.ink);
        pdfText(language === "en" ? "Project Photos" : "Photos du projet", margin, cursorY);
        cursorY += 18;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(10);
        pdf.setTextColor(...palette.muted);
        pdfText(language === "en" ? "Before / After and plans as provided in the app." : "Avant / Après et plans tels qu'affichés dans l'application.", margin, cursorY);
        cursorY += 16;

        // Load images (data URLs)
        const photoSlots = [
            { label: language === "en" ? "Before" : "Avant", dataUrl: estimate?.beforePhoto },
            { label: language === "en" ? "Before 2" : "Avant 2", dataUrl: estimate?.beforePhoto2 },
            { label: language === "en" ? "After" : "Après", dataUrl: estimate?.afterPhoto },
            { label: language === "en" ? "After 2" : "Après 2", dataUrl: estimate?.afterPhoto2 },
            { label: language === "en" ? "Plan 1" : "Plan 1", dataUrl: estimate?.planPhoto1 },
            { label: language === "en" ? "Plan 2" : "Plan 2", dataUrl: estimate?.planPhoto2 },
            { label: language === "en" ? "Plan 3" : "Plan 3", dataUrl: estimate?.planPhoto3 }
        ];
        // Layout: 2 rows of 2 (before/after), 1 row of 3 (plans)
        const slotW = 110, slotH = 82, slotGap = 18;
        let rowY = cursorY;
        // First row: before/after
        let colX = margin;
        for (let i = 0; i < 2; ++i) {
            const slot = photoSlots[i];
            if (slot.dataUrl) {
                const img = await tryLoadPdfImage(slot.dataUrl, loadImageElement);
                if (img?.imageData) {
                    pdf.addImage(img.imageData, img.format, colX, rowY, slotW, slotH);
                    pdf.setFontSize(8);
                    pdf.setTextColor(...palette.ink);
                    pdfText(slot.label, colX, rowY + slotH + 10);
                }
            }
            colX += slotW + slotGap;
        }
        // Second row: after/after2
        colX = margin;
        rowY += slotH + 32;
        for (let i = 2; i < 4; ++i) {
            const slot = photoSlots[i];
            if (slot.dataUrl) {
                const img = await tryLoadPdfImage(slot.dataUrl, loadImageElement);
                if (img?.imageData) {
                    pdf.addImage(img.imageData, img.format, colX, rowY, slotW, slotH);
                    pdf.setFontSize(8);
                    pdf.setTextColor(...palette.ink);
                    pdfText(slot.label, colX, rowY + slotH + 10);
                }
            }
            colX += slotW + slotGap;
        }
        // Third row: plans
        colX = margin;
        rowY += slotH + 32;
        for (let i = 4; i < 7; ++i) {
            const slot = photoSlots[i];
            if (slot.dataUrl) {
                const img = await tryLoadPdfImage(slot.dataUrl, loadImageElement);
                if (img?.imageData) {
                    pdf.addImage(img.imageData, img.format, colX, rowY, slotW, slotH);
                    pdf.setFontSize(8);
                    pdf.setTextColor(...palette.ink);
                    pdfText(slot.label, colX, rowY + slotH + 10);
                }
            }
            colX += slotW + slotGap;
        }
        cursorY = rowY + slotH + 24;

        // QR code and share link (Dropbox/Drive)
        if (hasGalleryQr) {
            try {
                const QRCode = await import("qrcode");
                const qrDataUrl = await QRCode.toDataURL(shareLinkUrl, { width: 120, margin: 1, color: { dark: "#081f43", light: "#ffffff" } });
                const qrImg = await tryLoadPdfImage(qrDataUrl, loadImageElement);
                if (qrImg?.imageData) {
                    pdf.addImage(qrImg.imageData, qrImg.format, margin, cursorY, 60, 60);
                }
            } catch (_e) { /* skip QR if error */ }
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(10);
            pdf.setTextColor(...palette.ink);
            pdfText((shareLinkLabel || estimate?.shareLinkLabel || (language === "en" ? "Photos & video" : "Photos & vidéo")), margin + 70, cursorY + 16);
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(9);
            pdf.setTextColor(34, 74, 140);
            pdfText(shareLinkUrl, margin + 70, cursorY + 36);
            // DEBUG: print value to PDF for confirmation
            pdf.setFontSize(7);
            pdf.setTextColor(186, 26, 26);
            pdfText(`[DEBUG: shareLinkUrl=${shareLinkUrl}]`, margin + 70, cursorY + 52);
            cursorY += 70;
        }
        cursorY += 10;
    }

    const pageCount = pdf.getNumberOfPages();
    for (let pageIndex = 1; pageIndex <= pageCount; pageIndex += 1) {
        pdf.setPage(pageIndex);
        pdf.setTextColor(...palette.muted);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        pdfText(`Page ${pageIndex} / ${pageCount}`, pageWidth - margin, pageHeight - 10, { align: "right" });
    }

    const fileName = `${String(projectName || "projet").replace(/[^a-z0-9-_]+/gi, "-")}-presentation.pdf`;
    pdf.save(fileName);

    return fileName;
}