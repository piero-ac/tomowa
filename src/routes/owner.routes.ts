import express from "express";

import * as ownerController from "../controllers/owners.controller.js";

const router = express.Router();

router.get("/", ownerController.listOwners);

export default router;
