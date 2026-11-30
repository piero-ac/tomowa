import express from "express";

import * as availabilityController from "../controllers/availabilities.controller.js";
import proposalRouter from "./proposal.routes.js";

const router = express.Router();

router.get("/", availabilityController.browseAvailabilities);
router.post("/", availabilityController.createAvailability);
router.get("/:availabilityId", availabilityController.getAvailabilityById);
router.get("/:availabilityId/openings", availabilityController.getOpenings);
router.use("/:availabilityId/requests", proposalRouter);
router.patch("/:availabilityId", availabilityController.updateAvailability);
router.delete("/:availabilityId", availabilityController.deleteAvailability);

export default router;
