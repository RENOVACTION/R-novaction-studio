const express = require("express");

const {
	createProjectUser,
	createProjectVersion,
	getProjectUsers,
	getProjectVersions,
	getProjectVersionFull,
	removeProjectRecord,
	removeProjectVersion
} = require("../controllers/projectController");

const router = express.Router();

router.get("/users", getProjectUsers);
router.post("/users", createProjectUser);
router.get("/versions/:versionId", getProjectVersionFull);
router.delete("/versions/:versionId", removeProjectVersion);
router.get("/", getProjectVersions);
router.post("/", createProjectVersion);
router.delete("/:projectId", removeProjectRecord);

module.exports = router;
