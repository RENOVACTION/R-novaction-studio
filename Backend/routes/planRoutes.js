const express = require("express");

const { submitPlan } = require("../controllers/planController");

const router = express.Router();

router.post("/", submitPlan);

module.exports = router;