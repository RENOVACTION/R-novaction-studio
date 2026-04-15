const express = require("express");

const { getLaborRateBooks, submitDesign } = require("../controllers/designController");

const router = express.Router();

router.get("/labor-rate-books", getLaborRateBooks);
router.post("/", submitDesign);

module.exports = router;