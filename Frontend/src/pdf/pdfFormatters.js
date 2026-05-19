/* Formatters numériques pour les tableaux PDF (BOM, métrés, etc.).
 *
 * Conventions :
 *   - Entrée non finie (NaN, Infinity, null, undefined) → "-"
 *   - fmtNum : arrondi à 1 décimale (ex: 12.34 → 12.3)
 *   - fmtInt : arrondi à l'entier (ex: 12.6 → 13)
 *
 * Les valeurs retournées sont mixtes (number | string "-") car les
 * sites d'appel les passent directement à `pdf.text(...)` qui accepte
 * les deux. Si tu as besoin d'un type homogène, fais `String(fmtNum(v))`.
 */

export function fmtNum(v) {
    if (!Number.isFinite(v)) return "-";
    return Math.round(v * 10) / 10;
}

export function fmtInt(v) {
    if (!Number.isFinite(v)) return "-";
    return Math.round(v);
}
