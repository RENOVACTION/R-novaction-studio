const { validateDesignPayload } = require("../utils/validateInput");
const { getActiveLaborRateBook } = require("../services/laborRateBookService");

function submitDesign(req, res, next) {
    try {
        const design = validateDesignPayload(req.body);

        res.status(200).json({
            message: "Options de design recues avec succes",
            design,
            sections: Object.keys(design).length
        });
    } catch (error) {
        next(error);
    }
}

function getLaborRateBooks(req, res, next) {
    try {
        const result = getActiveLaborRateBook();

        res.status(200).json({
            message: "Tarifs de main-d'oeuvre charges avec succes",
            ...result
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getLaborRateBooks,
    submitDesign
};