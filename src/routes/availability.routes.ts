import express from "express";

import * as availabilityController from "../controllers/availabilities.controller.js";

const router = express.Router();

router.get("/", availabilityController.browseAvailabilities);
router.post("/", availabilityController.createAvailability);
router.get("/:availabilityId", availabilityController.getAvailabilityById);
router.get("/:availabilityId/openings", availabilityController.getOpenings);
router.patch("/:availabilityId", availabilityController.updateAvailability);
router.delete("/:availabilityId", availabilityController.deleteAvailability);

export default router;
