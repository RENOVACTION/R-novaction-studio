/* Sanitizer pour textes envoyés à jsPDF (Helvetica WinAnsi).
 *
 * jsPDF corrompt toute la chaîne dès qu'un caractère est hors Latin-1
 * (U+0000..U+00FF) : il bascule en UTF-16BE et chaque caractère se
 * retrouve préfixé d'un faux « & » dans le PDF.
 *
 * On normalise donc les caractères typographiques courants
 * (tirets, guillemets, primes, espaces fines, fractions, etc.)
 * vers des équivalents ASCII-safe, et on remplace tout résidu hors
 * Latin-1 par « ? ».
 *
 * Voir aussi `patchPdfTextWithSanitizer()` pour appliquer le sanitizer
 * automatiquement à toutes les chaînes envoyées à `pdf.text(...)`.
 */

export function sanitizePdfText(raw) {
    if (raw == null) return "";
    let s = String(raw);
    s = s
        .replace(/\u2033/g, '"')   // ″ double prime → "
        .replace(/\u2032/g, "'")   // ′ prime → '
        .replace(/\u2014/g, "-")   // — em dash
        .replace(/\u2013/g, "-")   // – en dash
        .replace(/\u2212/g, "-")   // − minus
        .replace(/\u2026/g, "...") // …
        .replace(/\u00A0/g, " ")   // nbsp
        .replace(/\u2009/g, " ")   // thin space
        .replace(/\u202F/g, " ")   // narrow nbsp
        .replace(/\u2018|\u2019/g, "'") // ’ ‘
        .replace(/\u201C|\u201D/g, '"') // “ ”
        .replace(/\u2248/g, "~")   // ≈ approx
        .replace(/\u00D7/g, "x")   // × multiplication
        .replace(/\u00B7/g, "-")   // · middle dot
        .replace(/\u2022/g, "-")   // • bullet
        .replace(/\u215B/g, "1/8").replace(/\u215C/g, "3/8")
        .replace(/\u215D/g, "5/8").replace(/\u215E/g, "7/8")
        .replace(/\u2153/g, "1/3").replace(/\u2154/g, "2/3")
        .replace(/\u2155/g, "1/5").replace(/\u2156/g, "2/5")
        .replace(/\u2157/g, "3/5").replace(/\u2158/g, "4/5")
        .replace(/\u2159/g, "1/6").replace(/\u215A/g, "5/6")
        .replace(/\u00BC/g, "1/4").replace(/\u00BD/g, "1/2")
        .replace(/\u00BE/g, "3/4");
    // Remplace tout caractère restant > U+00FF par '?'
    s = s.replace(/[^\x00-\xFF]/g, "?");
    return s;
}

/* Monkey-patch sur une instance jsPDF : applique `sanitizePdfText`
 * automatiquement à TOUTES les chaînes (string ou array) envoyées à
 * `pdf.text(...)`. Couvre titres, captions, footers, BOM, etc. sans
 * avoir à modifier chaque site d'appel. */
export function patchPdfTextWithSanitizer(pdf) {
    const orig = pdf.text.bind(pdf);
    pdf.text = function patchedText(text, ...rest) {
        const safe = Array.isArray(text)
            ? text.map(sanitizePdfText)
            : sanitizePdfText(text);
        return orig(safe, ...rest);
    };
    return pdf;
}
