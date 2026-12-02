import express from "express";

import * as availabilityController from "../controllers/availabilities.controller.js";
import * as meController from "../controllers/me.controller.js";

const router = express.Router();

router.get("/profile", meController.getProfile);
router.patch("/profile", meController.updateProfile);
router.get("/sessions-created", meController.getCreatedSessions);
router.get("/session-requests", meController.getUserSessionRequests);
router.get("/requests-to-review", meController.getRequestsToReview);
router.get("/sessions-booked", meController.getBookedSessions);
router.get("/availabilities", availabilityController.getOwnAvailabilities);

export default router;
