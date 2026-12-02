import { Router } from "express";
import multer from "multer";
import { authMiddleware } from "../../middlewares/auth.middleware";
import {
	getPublishedGallery,
	getGalleryBySlug,
	getMyGallery,
	getAdminGallery,
	createGalleryItem,
	publishGalleryItem,
	shareGalleryItem,
	deleteGalleryItem,
	importGalleryItems,
} from "./gallery.controller.js";
import {
	toggleLike,
	getMyLikes,
	listComments,
	addComment,
	removeComment,
} from "./galleryEngagement.controller.js";

const router = Router();
const upload = multer({
	dest: "uploads/",
	limits: { fileSize: 100 * 1024 * 1024 },
});

router.get("/", getPublishedGallery);

// Likes and comments: anyone can read them; liking and commenting need an account.
const ANY_ACCOUNT = ["USER", "CHARITY", "CHARITY_STAFF", "ADMIN"];
router.get("/likes/mine", authMiddleware(ANY_ACCOUNT), getMyLikes);
router.post("/:id/like", authMiddleware(ANY_ACCOUNT), toggleLike);
router.get("/:id/comments", listComments);
router.post("/:id/comments", authMiddleware(ANY_ACCOUNT), addComment);
router.delete("/:id/comments/:commentId", authMiddleware(ANY_ACCOUNT), removeComment);
router.get("/slug/:slug", getGalleryBySlug);

router.get(
	"/mine",
	authMiddleware(["USER", "CHARITY", "CHARITY_STAFF", "ADMIN"]),
	getMyGallery,
);
router.get("/admin/all", authMiddleware(["ADMIN"]), getAdminGallery);

router.post(
	"/",
	authMiddleware(["USER", "CHARITY", "CHARITY_STAFF", "ADMIN"]),
	upload.single("media"),
	createGalleryItem,
);

router.post(
	"/import",
	authMiddleware(["USER", "CHARITY", "CHARITY_STAFF", "ADMIN"]),
	importGalleryItems,
);

router.patch("/:id/publish", authMiddleware(["ADMIN"]), publishGalleryItem);

router.post(
	"/:id/share",
	authMiddleware(["USER", "CHARITY", "CHARITY_STAFF", "ADMIN"]),
	shareGalleryItem,
);

router.delete(
	"/:id",
	authMiddleware(["USER", "CHARITY", "CHARITY_STAFF", "ADMIN"]),
	deleteGalleryItem,
);

export default router;
