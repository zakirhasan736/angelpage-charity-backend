import { Router } from "express";
import multer from "multer";
import { getCharityProducts, getProductsByCharity, getAvailableCharities } from "./appAllProducts.controller";
import {
	createProduct,
	editProduct,
	archiveProduct,
	relistProduct,
	deleteProduct,
	getCategoryProducts,
	getAllProducts,
	getOriginCounts,
	backfillMarkets,
	getProductFeed,
	getProductSitemap,
	getProductDetails,
	getProductsByCategory,
	getProductsByLatest,
	getRoleBasedListings,
	getListingProducts,
	getRelatedProducts,
	getDraftProducts,
	getPendingReviewProducts,
	reviewProduct,
	getEbayAffiliateFeed,
	bulkCreateProducts,
	searchSuggest,
	setProductPromoted,
	updateProductSocialPosting,
	trackAffiliateClick,
	goToAffiliate,
} from "./products.controller";
import {
	createProductReview,
	getProductReviews,
	getPendingProductReviews,
	moderateProductReview,
	canUserReviewProduct,
} from "./productReviews.controller";
import { authMiddleware } from "../../middlewares/auth.middleware";
import { actAsCharity } from "../../middlewares/actAsCharity.middleware.js";

// Configure multer for file handling
const upload = multer({ dest: "uploads/" });

const router = Router();

router.post(
	"/bulk",
	authMiddleware(), actAsCharity,
	bulkCreateProducts,
);

// Create a product
router.post(
	"/create",
	authMiddleware(), actAsCharity,
	upload.fields([
		{ name: "images", maxCount: 10 },
		{ name: "videos", maxCount: 2 },
	]),
	createProduct,
);



// List all products
router.get("/all", getAllProducts);
router.get("/origins", getOriginCounts);
router.get("/feed", getProductFeed);
router.get("/sitemap", getProductSitemap);
router.get("/search-suggest", searchSuggest);

// Public endpoint to fetch category-based products
router.get("/category", getCategoryProducts);

// Get product details by ID
router.get("/details/:productId", getProductDetails);

// Affiliate hand-off (eBay, Amazon, partner feeds): count the click, then go
router.get("/:productId/go", goToAffiliate);
router.post("/:productId/affiliate-click", trackAffiliateClick);

router.get("/:productId/reviews", getProductReviews);
router.get(
	"/:productId/reviews/eligibility",
	authMiddleware(),
	canUserReviewProduct,
);
router.post("/:productId/reviews", authMiddleware(), createProductReview);

router.get(
	"/admin/reviews/pending",
	authMiddleware(["ADMIN"]),
	getPendingProductReviews,
);
router.patch(
	"/admin/reviews/:reviewId",
	authMiddleware(["ADMIN"]),
	moderateProductReview,
);

// Fetch products by category
router.get("/category/:category", getProductsByCategory);

// Fetch latest products
router.get("/listing/latest-products", getProductsByLatest);

// Public endpoint to fetch related products
router.get("/related", getRelatedProducts);

// global suggetion endpoint public access
router.get("/related", getRelatedProducts);

// Fetch user's own listings
router.get("/mylistings", authMiddleware(), actAsCharity, getListingProducts);




// Edit a product by ID
router.put("/:productId", authMiddleware(), actAsCharity, editProduct);

router.patch(
	"/:productId/social-posting",
	authMiddleware(), actAsCharity,
	updateProductSocialPosting,
);

// Archive (soft delete) a product by ID
router.patch("/:productId/archive", authMiddleware(), actAsCharity, archiveProduct);

// Re-list an archived product
router.patch("/:productId/relist", authMiddleware(), actAsCharity, relistProduct);

// Archive (draft product) a product by ID
router.patch("/:productId/draft", authMiddleware(), actAsCharity, getDraftProducts);

// Fetch products based on user role (USER or CHARITY)
router.get("/listings", authMiddleware(), actAsCharity, getRoleBasedListings);

// Permanently delete a product by ID
router.delete("/:productId", authMiddleware(), actAsCharity, deleteProduct);

// =====eBay charity products
// router.get("/:seller", getProductsBySeller);
router.get("/all-charity-products", getCharityProducts);
router.get("/charity/:charityName", getProductsByCharity);
router.get("/charities", getAvailableCharities);

router.post("/admin/backfill-markets", authMiddleware(["ADMIN"]), backfillMarkets);
router.get("/admin/pending-review", authMiddleware(["ADMIN"]), getPendingReviewProducts);
router.patch("/:productId/review", authMiddleware(["ADMIN"]), reviewProduct);
router.patch(
	"/:productId/promoted",
	authMiddleware(["ADMIN"]),
	setProductPromoted,
);
router.get("/ebay-affiliate/feed", authMiddleware(["ADMIN"]), getEbayAffiliateFeed);

export default router;
