import express from "express";

import * as proposalController from "../controllers/proposals.controller.js";

// Session Requests within an Availability (proposals), mounted under
// `/availabilities/:availabilityId/requests`.
const router = express.Router({
	mergeParams: true,
});

router.get("/", proposalController.getProposals);
router.post("/", proposalController.createProposal);
router.post("/:requestId/approve", proposalController.approveProposal);
router.post("/:requestId/decline", proposalController.declineProposal);
router.post("/:requestId/cancel", proposalController.cancelProposal);

export default router;
