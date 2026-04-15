const rawLaborRateBookCatalog = require("../data/labor-rate-books.json");
const { normalizeLaborRateBookCatalog } = require("../utils/laborRateBookCatalog");

const laborRateBookCatalog = normalizeLaborRateBookCatalog(rawLaborRateBookCatalog);

function cloneJsonValue(value) {
    return JSON.parse(JSON.stringify(value));
}

function getLaborRateBookCatalog() {
    return cloneJsonValue(laborRateBookCatalog);
}

function getActiveLaborRateBook() {
    const catalog = getLaborRateBookCatalog();
    const activeBook = Array.isArray(catalog.books)
        ? catalog.books.find((entry) => entry.id === catalog.activeBookId) || catalog.books[0] || null
        : null;

    return {
        catalogVersion: catalog.catalogVersion || 1,
        activeBookId: activeBook?.id || catalog.activeBookId || "",
        activeBook,
        books: Array.isArray(catalog.books) ? catalog.books : []
    };
}

module.exports = {
    getLaborRateBookCatalog,
    getActiveLaborRateBook
};