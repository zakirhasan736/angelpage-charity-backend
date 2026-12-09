import { Router } from "express";
import { authMiddleware } from "../../middlewares/auth.middleware";
import {
	listMyAlerts,
	createProductAlert,
	deleteProductAlert,
	setDealAlerts,
	getProductAlert,
} from "./alerts.controller.js";

const router = Router();
router.get("/", authMiddleware(), listMyAlerts);
router.post("/", authMiddleware(), createProductAlert);
router.put("/deals", authMiddleware(), setDealAlerts);
router.get("/product/:productId", authMiddleware(), getProductAlert);
router.delete("/product/:productId", authMiddleware(), deleteProductAlert);
export default router;
