const { validatePlanPayload } = require("../utils/validateInput");

function submitPlan(req, res, next) {
    try {
        const plan = validatePlanPayload(req.body);

        res.status(200).json({
            message: "Plan recu avec succes",
            plan,
            summary: {
                walls: plan.walls.length,
                doors: plan.doors.length,
                windows: plan.windows.length
            }
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    submitPlan
};