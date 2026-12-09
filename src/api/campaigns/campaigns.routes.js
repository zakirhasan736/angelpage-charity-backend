import { Router } from "express";
import { authMiddleware } from "../../middlewares/auth.middleware";
import {
	getActive,
	getCampaign,
	adminList,
	adminCreate,
	adminUpdate,
	adminDelete,
	adminAnnounce,
	cronTick,
} from "./campaigns.controller.js";

const router = Router();
router.get("/active", getActive);
router.get("/cron", cronTick);
router.get("/admin/all", authMiddleware(["ADMIN"]), adminList);
router.post("/admin", authMiddleware(["ADMIN"]), adminCreate);
router.put("/admin/:id", authMiddleware(["ADMIN"]), adminUpdate);
router.delete("/admin/:id", authMiddleware(["ADMIN"]), adminDelete);
router.post("/admin/:id/announce", authMiddleware(["ADMIN"]), adminAnnounce);
router.get("/:key", getCampaign);
export default router;
