import { Router } from "express";
import multer from "multer";
import { authMiddleware } from "../../middlewares/auth.middleware";
import { apiRateLimiter, assistantRateLimiter } from "../../middlewares/rateLimit.middleware.js";
import {
	aiStatus,
	analyzeImage,
	enhanceListingHandler,
	enhanceBlogHandler,
	suggestEventHandler,
	smartSearchHandler,
	searchByImageHandler,
	generateProductImagesHandler,
	enrichSpreadsheetHandler,
	shopAssistantHandler,
	shopAssistantStarters,
} from "./ai.controller.js";

const router = Router();
const upload = multer({
	storage: multer.memoryStorage(),
	limits: { fileSize: 5 * 1024 * 1024 },
	fileFilter: (req, file, cb) => {
		if (["image/jpeg", "image/png", "image/webp", "image/jpg"].includes(file.mimetype)) {
			cb(null, true);
		} else {
			cb(new Error("Only JPG, PNG, or WebP images are allowed."));
		}
	},
});

router.get("/status", apiRateLimiter, aiStatus);

router.post(
	"/analyze-image",
	apiRateLimiter,
	authMiddleware(["USER", "CHARITY", "ADMIN"]),
	upload.single("image"),
	analyzeImage,
);

router.post(
	"/enhance-listing",
	apiRateLimiter,
	authMiddleware(["USER", "CHARITY", "ADMIN"]),
	enhanceListingHandler,
);

router.post(
	"/enhance-blog",
	apiRateLimiter,
	authMiddleware(["USER", "CHARITY", "ADMIN"]),
	enhanceBlogHandler,
);

router.post(
	"/suggest-event",
	apiRateLimiter,
	authMiddleware(["USER", "CHARITY", "ADMIN"]),
	suggestEventHandler,
);

router.post("/smart-search", apiRateLimiter, smartSearchHandler);

// shopping assistant: public (signed-out shoppers too), its own rate limit
router.get("/shop-assistant", shopAssistantStarters);
router.post("/shop-assistant", assistantRateLimiter, shopAssistantHandler);

router.post(
	"/search-by-image",
	apiRateLimiter,
	upload.single("image"),
	searchByImageHandler,
);

router.post(
	"/generate-product-images",
	apiRateLimiter,
	authMiddleware(["USER", "CHARITY", "ADMIN"]),
	upload.single("image"),
	generateProductImagesHandler,
);

router.post(
	"/enrich-spreadsheet",
	apiRateLimiter,
	authMiddleware(["USER", "CHARITY", "ADMIN"]),
	enrichSpreadsheetHandler,
);

export default router;
