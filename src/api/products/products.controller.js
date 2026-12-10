import mongoose from "mongoose";
import { affiliateOutUrl, isAffiliateProduct } from "../../utils/affiliateUrl.js";
// import { Request, Response } from "express";
import Product from "../../models/Product.model";
import { resolveCharityId, isCharityAccountRole } from "../../utils/charityAccess.js";
import User from "../../models/User.model";
import Charity from "../../models/Charity.model";
import { parseSocialPostingInput } from "../../services/socialPosting.service.js";
import { queueAutoPostNewListing } from "../../api/social/socialPosts.controller.js";
import { queueCreatorSocialPost, parseCrossPost, PRODUCT_TARGETS } from "../../services/creatorSocialPost.service.js";
import { getReviewSummaryForProduct, isAdminUser } from "./productReviews.controller.js";
import {
	fireMarketingEvent,
	JOURNEY_EVENTS,
} from "../../services/marketingJourneys.service.js";
import { notifyCharityNewListing } from "../../utils/notifyCharity";
import cloudinary from "../../config/cloudinary";
import {
	buildUniqueProductSlug,
	resolveProductLookup,
} from "../../utils/productSlug.js";
import { calculateProfitSplit } from "../../utils/profitSplit.js";
import { parseSellingMode, sellingModeFields, PROTECTED_PRODUCT_FIELDS } from "../../utils/sellingMode.js";
import { searchProducts, shapeProduct } from "../../services/productSearch.service.js";
import { marketFilter, requestMarket, MARKET_CURRENCY, backfillProductMarkets } from "../../utils/productMarket.js";
import { ORIGINS, adminIdSet, dealInfo, dealQuery, originQuery, productOrigin, rawSellerId } from "../../utils/productOrigin.js";

const parseSellAreas = (raw) => {
	if (!raw) return [];
	if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
	if (typeof raw === "string") {
		try {
			const parsed = JSON.parse(raw);
			if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
		} catch {
			/* comma-separated */
		}
		return raw
			.split(",")
			.map((s) => s.trim())
			.filter(Boolean);
	}
	return [];
};

const parseFulfillmentType = (value) => {
	const allowed = ["uk_shipping", "personal_delivery", "self_collect", "local_only"];
	return allowed.includes(value) ? value : "uk_shipping";
};

// Create a new product
export const createProduct = async (req, res) => {
	const {
		name,
		price,
		charityProfit,
		category,
		charity,
		additionalInfo,
		subcategory,
		condition,
		brand,
		material,
		color,
		size,
		weight,
		dimensions,
		selectedCharityName,
		selectedCharityId,
		status,
		quantity,
		socialPosting,
		crossPost,
		sellerSharePercent,
		fulfillmentType,
		sellAreas,
		sellingMode,
		affiliateUrl,
		storeName,
	} = req.body;

	const { userId, role } = req.user;
	const isLink = parseSellingMode(sellingMode) === "link";
	const modeFields = sellingModeFields({ sellingMode, affiliateUrl, storeName });

	try {
		if (!name || !price || !category) {
			return res
				.status(400)
				.json({ message: "Name, price, and category are required." });
		}
		if (modeFields.error && status !== "DRAFT") {
			return res.status(400).json({ message: modeFields.error });
		}
		// Parse dimensions if it's a string
		let parsedDimensions = null;
		if (dimensions) {
			if (typeof dimensions === "string") {
				try {
					parsedDimensions = JSON.parse(dimensions);
				} catch (err) {
					return res.status(400).json({
						message:
							"Invalid dimensions format. It must be a valid JSON object.",
					});
				}
			} else if (typeof dimensions === "object") {
				parsedDimensions = dimensions;
			} else {
				return res.status(400).json({
					message:
						"Invalid dimensions format. It must be an object or a JSON string.",
				});
			}
		}
		// Handle file uploads (images + optional videos)
		const images = [];
		const videos = [];
		const imageFiles = req.files?.images
			? (Array.isArray(req.files.images) ? req.files.images : [req.files.images])
			: Array.isArray(req.files)
				? req.files
				: [];
		const videoFiles = req.files?.videos
			? (Array.isArray(req.files.videos) ? req.files.videos : [req.files.videos])
			: [];

		for (const file of imageFiles) {
			const result = await cloudinary.uploader.upload(file.path, {
				folder: "products",
			});
			images.push({ url: result.secure_url, altText: name || "" });
		}
		for (const file of videoFiles) {
			const result = await cloudinary.uploader.upload(file.path, {
				folder: "products/videos",
				resource_type: "video",
			});
			videos.push({ url: result.secure_url, altText: name || "" });
		}
		// Branded catalogue photos are already on Cloudinary. Accept only those URLs.
		if (req.body?.imageUrls) {
			let remote = req.body.imageUrls;
			if (typeof remote === "string") {
				try {
					remote = JSON.parse(remote);
				} catch {
					remote = [];
				}
			}
			if (Array.isArray(remote)) {
				for (const url of remote) {
					if (
						typeof url === "string" &&
						url.startsWith("https://res.cloudinary.com/")
					) {
						images.push({ url, altText: name || "" });
					}
				}
			}
		}

		// Determine the charity association based on the role
		let charityId = null;
		if (role === "USER") {
			// link listings are sold on the seller's own store: a charity is optional
			if (!charity && status !== "DRAFT" && !isLink) {
				return res
					.status(400)
					.json({ message: "Charity is required for USER role." });
			}
			charityId = charity || null;
		} else if (role === "CHARITY") {
			charityId = userId;
		}

		const parsedQuantity = Math.max(1, parseInt(quantity, 10) || 1);

		const requestedStatus = status || "DRAFT";
		let finalStatus = requestedStatus;
		if (requestedStatus === "LIVE") {
			finalStatus = "PENDING_REVIEW";
		}

		const slug = await buildUniqueProductSlug(name);

		const numericPrice = parseFloat(price);
		const sharePct = Math.min(
			100,
			Math.max(0, parseFloat(sellerSharePercent) || 0),
		);
		const split = calculateProfitSplit(numericPrice, sharePct);
		const resolvedFulfillment = parseFulfillmentType(fulfillmentType);
		const resolvedAreas = parseSellAreas(sellAreas);

		if (!isLink && resolvedFulfillment === "local_only" && resolvedAreas.length === 0) {
			return res.status(400).json({
				message: "Add at least one area for local-only listings.",
			});
		}

		if (
			!isLink &&
			resolvedFulfillment === "uk_shipping" &&
			finalStatus !== "DRAFT" &&
			(!weight || !parsedDimensions?.height || !parsedDimensions?.width)
		) {
			return res.status(400).json({
				message:
					"Weight and package dimensions are required for UK shipping listings.",
			});
		}

		// Create a new product
		const newProduct = new Product({
			name,
			slug,
			price,
			charityProfit: split.charityProfit,
			sellerSharePercent: sharePct,
			sellerProfit: split.sellerProfit,
			fulfillmentType: resolvedFulfillment,
			sellAreas: resolvedAreas,
			category,
			charity: charityId,
			additionalInfo,
			subcategory,
			condition,
			brand,
			material,
			color,
			size,
			weight,
			dimensions: parsedDimensions,
			selectedCharityName,
			selectedCharityId,
			seller: userId,
			images,
			videos,
			quantity: parsedQuantity,
			stockRemaining: parsedQuantity,
			status: finalStatus,
			isArchived: false,
			socialPosting: parseSocialPostingInput(socialPosting),
			crossPost: parseCrossPost(crossPost, PRODUCT_TARGETS),
			source: "angelpage",
			...(modeFields.error ? { checkoutMode: "stripe" } : modeFields),
			// no money passes through Angelpage for a link listing, so no charity split
			...(isLink ? { charityProfit: 0, sellerProfit: 0 } : {}),
		});

		const savedProduct = await newProduct.save();
		if (finalStatus === "LIVE") {
			queueCreatorSocialPost("product", savedProduct._id).catch((err) => console.error("Creator social queue failed:", err));
		}

		// Add the product to the respective user or charity's listedProducts
		const model = role === "USER" ? User : Charity;
		await model.findByIdAndUpdate(userId, {
			$push: { listedProducts: savedProduct._id },
		});

		// If the product is associated with a selected charity, add it to their listedProducts
		if (selectedCharityId) {
			await Charity.findByIdAndUpdate(selectedCharityId, {
				$push: { listedProducts: savedProduct._id },
			});
		}

		if (selectedCharityId && finalStatus === "LIVE") {
			const sellerProfile =
				role === "USER"
					? await User.findById(userId).select("firstName lastName")
					: await Charity.findById(userId).select("charityName firstName");
			const sellerName =
				role === "CHARITY"
					? sellerProfile?.charityName
					: `${sellerProfile?.firstName || ""} ${sellerProfile?.lastName || ""}`.trim();

			await notifyCharityNewListing({
				charityId: selectedCharityId,
				productId: savedProduct._id,
				productName: name,
				sellerName,
			});
		}

		return res.status(201).json({
			message:
				finalStatus === "PENDING_REVIEW"
					? "Product submitted for admin review. It will go live once approved."
					: "Product created successfully",
			product: savedProduct,
		});
	} catch (error) {
		console.error("Error creating product:", error);
		return res.status(500).json({ message: "Failed to create product." });
	}
};



// Fetch all products (public access)
/**
 * Public catalogue. Old callers (no params) still get every live item.
 * Filters: ?origin=amazon,ebay,store,charity,seller,angelpage  ?deals=true
 *   ?q=  ?category=  ?subcategory=  ?minPrice=  ?maxPrice=  ?condition=
 *   ?sort=newest|price_asc|price_desc|deals  ?page=  ?limit=  ?promoted=true
 * Every product carries `origin` (who sells it) and `deal` (was price, % off).
 */
export const getAllProducts = async (req, res) => {
	const { isArchived, status, promoted, origin, deals, q, category, subcategory, minPrice, maxPrice, condition, sort, page, limit } = req.query;
	const filtered = Boolean(origin || deals || q || category || minPrice || maxPrice || condition || sort || page || limit);

	try {
		const result = await searchProducts({
			market: requestMarket(req),
			status: status || "LIVE",
			isArchived: isArchived !== undefined ? isArchived === "true" : false,
			promoted: promoted === "true",
			origin,
			deals: deals === "true",
			q,
			category,
			subcategory,
			minPrice,
			maxPrice,
			condition,
			sort,
			page,
			limit: limit || (filtered ? 48 : 2000),
			count: filtered,
		});
		return res.status(200).json({
			products: result.products,
			...(filtered ? { total: result.total, page: result.page, limit: result.limit } : {}),
		});
	} catch (error) {
		console.error("Error fetching all products:", error);
		return res.status(500).json({ message: "Failed to fetch all products." });
	}
};

/** GET /products/origins: how many live items each source has (listing filter counts). */
export const getOriginCounts = async (req, res) => {
	try {
		const out = {};
		const base = [{ status: "LIVE", isArchived: false }, marketFilter(requestMarket(req))].filter(Boolean);
		for (const o of ORIGINS) {
			const oq = await originQuery(o);
			out[o] = await Product.countDocuments({ $and: [...base, oq] });
		}
		out.deals = await Product.countDocuments({ $and: [...base, dealQuery()] });
		return res.json({ counts: out });
	} catch (error) {
		return res.status(500).json({ message: "Failed to count sources." });
	}
};

/**
 * Lean public product URLs for the sitemap: live, not archived, in stock.
 *   ?page=&limit=            (limit ≤ 10000, default 5000)
 *   ?category=women          one category (lets the frontend batch sitemaps by topic)
 *   ?excludeCategories=a,b   everything outside the known categories
 * Sorted by _id so items do not move between sitemap files when edited.
 * Returns the first three image URLs for image sitemaps; echoes `category`
 * so the frontend can tell this version supports filtering.
 */
export const getProductSitemap = async (req, res) => {
	try {
		const limit = Math.min(10000, Math.max(1, Number(req.query.limit) || 5000));
		const page = Math.max(1, Number(req.query.page) || 1);
		const category = typeof req.query.category === "string" ? req.query.category.trim().toLowerCase() : "";
		const exclude =
			typeof req.query.excludeCategories === "string"
				? req.query.excludeCategories
						.split(",")
						.map((c) => c.trim().toLowerCase())
						.filter(Boolean)
				: [];

		const filter = {
			status: "LIVE",
			isArchived: false,
			// sample listings are for show, not for search engines
			isDemo: { $ne: true },
			$or: [{ stockRemaining: { $gt: 0 } }, { stockRemaining: { $exists: false } }],
		};
		if (category) filter.category = { $regex: `^${category.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" };
		else if (exclude.length) filter.category = { $nin: exclude.flatMap((c) => [c, c.charAt(0).toUpperCase() + c.slice(1)]) };

		const total = await Product.countDocuments(filter);
		const products = await Product.find(filter)
			.select("slug updatedAt images.url")
			.sort({ _id: 1 })
			.skip((page - 1) * limit)
			.limit(limit)
			.lean();

		return res.status(200).json({
			products: products.map((product) => ({
				slug: product.slug || String(product._id),
				updatedAt: product.updatedAt,
				images: (product.images || [])
					.map((image) => image?.url)
					.filter(Boolean)
					.slice(0, 3),
			})),
			total,
			page,
			pages: Math.max(1, Math.ceil(total / limit) || 1),
			...(category ? { category } : {}),
		});
	} catch (error) {
		console.error("Error building product sitemap:", error);
		return res.status(500).json({ message: "Failed to build product sitemap." });
	}
};

// Fetch products by category (public access)
export const getProductsByCategory = async (req, res) => {
	const { category } = req.params; 
	const { isArchived, status } = req.query; 

	try {
		const query = {
			category,
			...(isArchived !== undefined && { isArchived: isArchived === 'true' }),
			...(status && { status }),
			...(marketFilter(requestMarket(req)) || {}),
		};

		const products = await Product.find(query)
			.populate("seller", "firstName lastName userName profileImage  addresses charityName")
			.populate("charity", "charityName charityID profileImage   addresses")
			.sort({ isDemo: 1, createdAt: -1 }); // Sort products by the latest creation date

		if (!products || products.length === 0) {
			return res.status(404).json({ message: "No products found for this category." });
		}
		const adminIds = await adminIdSet();
		const productsWithAddress = products.map(product => shapeProduct(product, adminIds));
		return res.status(200).json({ products: productsWithAddress });
	} catch (error) {
		console.error("Error fetching products by category:", error);
		return res.status(500).json({ message: "Failed to fetch products by category." });
	}
};

// Fetch products by category or subcategory (public access)
export const getCategoryProducts = async (req, res) => {
	const { category, subcategory } = req.query; // Extract category and subcategory from query parameters
	const { isArchived , status} = req.query; // Optional query to handle archived state

	try {
		const query = {
			...(status && { status }),
		}; // Initialize query object
		const exact = value => ({
			$regex: `^${String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
			$options: "i",
		});
		if (category) query.category = exact(category);
		if (subcategory) query.subcategory = exact(subcategory);
		Object.assign(query, marketFilter(requestMarket(req)) || {});
		if (isArchived !== undefined) {
			query.isArchived = isArchived === "true"; // Handle archived filter
		} else {
			query.isArchived = false; // Default to showing only active products
		}

		const products = await Product.find(query)
			.populate("seller", "firstName lastName userName profileImage  addresses charityName")
			.populate("charity", "charityName charityID profileImage   addresses")
			.sort({ isDemo: 1, createdAt: -1 }); // Sort by creation date (newest first)

		if (!products || products.length === 0) {
			return res.status(200).json({ products: [] });
		}
		const adminIds = await adminIdSet();
		const productsWithAddress = products.map(product => shapeProduct(product, adminIds));

		return res.status(200).json({ products: productsWithAddress });
	} catch (error) {
		console.error("Error fetching category products:", error);
		return res.status(500).json({ message: "Failed to fetch category products." });
	}
};

// Fetch latest 10 products (public access)
export const getProductsByLatest = async (req, res) => {
	try {
		const products = await Product.find({ isArchived: false, status: "LIVE", ...(marketFilter(requestMarket(req)) || {}) })
			.populate("seller", "firstName lastName userName profileImage  addresses charityName")
			.populate("charity", "charityName charityID profileImage   addresses")
			.sort({ isDemo: 1, createdAt: -1 })
			.limit(10);

		if (!products || products.length === 0) {
			return res.status(404).json({ message: "No products found." });
		} 

		const adminIds = await adminIdSet();
		const productsWithAddress = products.map(product => shapeProduct(product, adminIds));

		return res.status(200).json({ products: productsWithAddress });
	} catch (error) {
		console.error("Error fetching latest products:", error);
		return res.status(500).json({ message: "Failed to fetch latest products." });
	}
};

// Controller for fetching related products
export const getRelatedProducts = async (req, res) => {
	const { category } = req.query;

	try {
		const products = await Product.find({ category, isArchived: false, status: "LIVE", ...(marketFilter(requestMarket(req)) || {}) })
			.sort({ isDemo: 1, createdAt: -1 })
			.limit(10)
			.populate('charity', 'charityName profileImage');

		if (!products.length) {
			return res.status(404).json({ message: 'No related products found.' });
		}

		const adminIds = await adminIdSet();
		const productsWithAddress = products.map(product => shapeProduct(product, adminIds));

		return res.status(200).json({ products: productsWithAddress });
	} catch (err) {
		console.error('Error fetching related products:', err);
		res.status(500).json({ message: 'Failed to fetch related products.' });
	}
};



// Get Product Details (Public Access)
export const getProductDetails = async (req, res) => {
	const { productId } = req.params;

	try {
		const product = await Product.findOne(resolveProductLookup(productId))
			.populate("seller", "_id firstName lastName charityName email profileImage  addresses")
			.populate("charity", "charityName email charityID storefrontId profileImage  addresses");

		if (!product) {
			return res.status(404).json({ message: "Product not found." });
		}

		const resolvedId = product._id.toString();

		// Determine the seller type
		let sellerType = null;

		if (product.seller) {
			sellerType = "USER";
		} else if (product.charity) {
			sellerType = "CHARITY";
		}

		// Return product details with charity and seller info
		const reviewSummary = await getReviewSummaryForProduct(resolvedId);

		return res.status(200).json({
			product: {
				id: product._id,
				slug: product.slug,
				name: product.name,
				additionalInfo: product.additionalInfo,
				price: product.price,
				charityProfit: product.charityProfit,
				sellerSharePercent: product.sellerSharePercent ?? 0,
				sellerProfit: product.sellerProfit ?? 0,
				fulfillmentType: product.fulfillmentType || "uk_shipping",
				sellAreas: product.sellAreas || [],
				description: product.additionalInfo,
				images: product.images,
				videos: product.videos || [],
				checkoutMode: product.checkoutMode || "stripe",
				ebayItemId: product.ebayItemId,
				ebayAffiliateUrl: product.ebayAffiliateUrl || (product.ebayItemId ? affiliateOutUrl(product) : null),
				affiliateUrl: product.affiliateUrl || null,
				affiliateStoreName: product.affiliateStoreName || null,
				outboundUrl: affiliateOutUrl(product),
				market: product.market || "US",
				currency: product.currency || MARKET_CURRENCY[product.market] || "USD",
				compareAtPrice: product.compareAtPrice ?? null,
				previousPrice: product.previousPrice ?? null,
				priceDroppedAt: product.priceDroppedAt ?? null,
				deal: dealInfo(product),
				origin: productOrigin(product, { adminIds: await adminIdSet(), sellerId: rawSellerId(product) }),
				isPromoted: product.isPromoted || false,
				isDemo: Boolean(product.isDemo),
				socialPosting: product.socialPosting,
				reviewSummary,
				category: product.category,
				subcategory: product.subcategory,
				condition: product.condition,
				brand: product.brand,
				material: product.material,
				color: product.color,
				size: product.size,
				status: product.status,
				// lets the product page mark sold items noindex / SoldOut
				isArchived: Boolean(product.isArchived),
				stockRemaining: typeof product.stockRemaining === "number" ? product.stockRemaining : 1,
				weight: product.weight,
				dimensions: {
					height: product.dimensions?.height || null,
					width: product.dimensions?.width || null,
					depth: product.dimensions?.depth || null,
				},
				createdAt: product.createdAt,
				charity: {
					id: product.charity?._id,
					charityName: product.charity?.charityName,
					charityID: product.charity?.charityID,
					storefrontId: product.charity?.storefrontId,
					profileImage: product.charity?.profileImage,
					address: product.charity?.addresses?.[0],
				},
				sellerType,
				seller: {
					id: product.seller?._id || product.charity?._id,
					firstName: product.seller?.firstName,
					lastName: product.seller?.lastName,
					charityName: product.charity?.charityName,
					profileImage: product.seller?.profileImage || product.charity?.profileImage,
					address: product.seller?.addresses?.[0] || product.charity?.addresses?.[0],
				},
			},
		});
	} catch (error) {
		console.error("Error fetching product details:", error);
		return res
			.status(500)
			.json({ message: "Failed to fetch product details." });
	}
};



export const getListingProducts = async (req, res) => {
	const { userId, role } = req.user; 
	const { status, isArchived } = req.query; 

	try {
		const query = {
			seller: userId, 
		};

		if (status) query.status = status; // Filter by status (e.g., DRAFT or LIVE)
		if (isArchived !== undefined) query.isArchived = isArchived === "true"; 


		if (role === "CHARITY") {
			query.$or = [{ seller: userId }, { charity: userId }];
		}

		const products = await Product.find(query)
			.populate("seller", "firstName lastName userName profileImage  addresses")
			.populate("charity", "charityName charityID profileImage addresses")
			.sort({ createdAt: -1 });

		const adminIds = await adminIdSet();
		const productsWithAddress = products.map(product => shapeProduct(product, adminIds));

		return res.status(200).json({ products: productsWithAddress });
	} catch (error) {
		console.error("Error fetching user products:", error);
		res.status(500).json({ message: "Failed to fetch user products." });
	}
};



// Edit a product
export const editProduct = async (req, res) => {
	try {
		const { productId } = req.params;
		const userId = req.user?.userId;
		const isCharity = req.user?.role === "CHARITY";

		const product = await Product.findById(productId);

		if (!product) {
			return res.status(404).json({ message: "Product not found" });
		}

		// Verify ownership
		const isOwner = isCharity
			? product.charity?.toString() === userId
			: product.seller?.toString() === userId;

		if (!isOwner) {
			return res.status(403).json({ message: "Unauthorized to edit this product" });
		}

		// Allow edits for `DRAFT` or `LIVE` only
		if (product.isArchived) {
			return res.status(400).json({ message: "Cannot edit archived products" });
		}

		const {
			socialPosting,
			crossPost,
			sellerSharePercent,
			fulfillmentType,
			sellAreas,
			sellingMode,
			affiliateUrl,
			storeName,
			status: requestedStatus,
			...body
		} = req.body;
		// Only listing content is editable here: ownership, review status,
		// checkout mode, money and counters are never taken from the client.
		const rest = Object.fromEntries(
			Object.entries(body).filter(([key]) => !PROTECTED_PRODUCT_FIELDS.includes(key) && !key.startsWith("$")),
		);
		Object.assign(product, rest);
		// members can change which charity their listing supports (for charity
		// accounts `charity` is the owner, so it stays fixed)
		if (!isCharity && body.charity && mongoose.Types.ObjectId.isValid(String(body.charity))) {
			product.charity = body.charity;
		}
		if (requestedStatus === "DRAFT" && product.status !== "SOLD") {
			product.status = "DRAFT";
		} else if (requestedStatus === "LIVE" && product.status !== "LIVE") {
			product.status = "PENDING_REVIEW";
		}
		const editingMode = sellingMode !== undefined;
		if (editingMode && !product.ebayItemId && (!product.source || product.source === "angelpage")) {
			const modeFields = sellingModeFields({ sellingMode, affiliateUrl, storeName });
			if (modeFields.error) return res.status(400).json({ message: modeFields.error });
			product.checkoutMode = modeFields.checkoutMode;
			product.affiliateUrl = modeFields.affiliateUrl;
			product.affiliateStoreName = modeFields.affiliateStoreName;
		}
		if (sellerSharePercent !== undefined) {
			product.sellerSharePercent = Math.min(
				100,
				Math.max(0, parseFloat(sellerSharePercent) || 0),
			);
		}
		if (fulfillmentType !== undefined) {
			product.fulfillmentType = parseFulfillmentType(fulfillmentType);
		}
		if (sellAreas !== undefined) {
			product.sellAreas = parseSellAreas(sellAreas);
		}
		if (product.checkoutMode === "affiliate_redirect") {
			product.charityProfit = 0;
			product.sellerProfit = 0;
		} else if (product.price != null) {
			const split = calculateProfitSplit(
				product.price,
				product.sellerSharePercent ?? 0,
			);
			product.charityProfit = split.charityProfit;
			product.sellerProfit = split.sellerProfit;
		}
		if (rest.name && rest.name !== product.name) {
			product.slug = await buildUniqueProductSlug(rest.name, product._id);
		}
		if (socialPosting !== undefined) {
			product.socialPosting = parseSocialPostingInput(socialPosting);
		}
		if (crossPost !== undefined) {
			product.crossPost = parseCrossPost(crossPost, PRODUCT_TARGETS);
		}
		await product.save();

		res.status(200).json({ message: "Product updated successfully", product });
	} catch (error) {
		console.error("Error editing product:", error);
		res.status(500).json({ message: "Failed to edit product" });
	}
};


// Archive (soft delete) a product
export const archiveProduct = async (req, res) => {
	try {
		const { productId } = req.params;
		const userId = req.user?.userId;
		const isCharity = req.user?.role === "CHARITY";

		const product = await Product.findById(productId);

		if (!product) {
			return res.status(404).json({ message: "Product not found" });
		}

		const isOwner = isCharity
			? product.charity?.toString() === userId
			: product.seller?.toString() === userId;

		if (!isOwner) {
			return res.status(403).json({ message: "Unauthorized to archive this product" });
		}

		product.status = "REMOVED";
		product.isArchived = true;

		await product.save();

		res.status(200).json({ message: "Product archived successfully", product });
	} catch (error) {
		console.error("Error archiving product:", error);
		res.status(500).json({ message: "Failed to archive product" });
	}
};

// Re-list an archived or sold product
export const relistProduct = async (req, res) => {
	try {
		const { productId } = req.params;
		const userId = req.user?.userId;
		const isCharity = req.user?.role === "CHARITY";
		const { quantity } = req.body;

		const product = await Product.findById(productId);
		if (!product) {
			return res.status(404).json({ message: "Product not found" });
		}

		const isOwner = isCharity
			? product.charity?.toString() === userId
			: product.seller?.toString() === userId;

		if (!isOwner) {
			return res.status(403).json({ message: "Unauthorized to re-list this product" });
		}

		const parsedQuantity = Math.max(1, parseInt(quantity, 10) || product.quantity || 1);
		product.isArchived = false;
		product.status = "PENDING_REVIEW";
		product.quantity = parsedQuantity;
		product.stockRemaining = parsedQuantity;
		await product.save();

		res.status(200).json({
			message: "Product submitted for admin review before going live",
			product,
		});
	} catch (error) {
		console.error("Error re-listing product:", error);
		res.status(500).json({ message: "Failed to re-list product" });
	}
};


export const getDraftProducts = async (req, res) => {
	try {
		const userId = req.user?.userId;
		const isCharity = req.user?.role === "CHARITY";

		const query = isCharity
			? { charity: userId, status: "DRAFT", isArchived: false }
			: { seller: userId, status: "DRAFT", isArchived: false };

		const products = await Product.find(query);

		res.status(200).json({ products });
	} catch (error) {
		console.error("Error fetching draft products:", error);
		res.status(500).json({ message: "Failed to fetch draft products" });
	}
};


// Permanently delete a product
export const deleteProduct = async (req, res) => {
	const { productId } = req.params;

	try {
		const deletedProduct = await Product.findByIdAndDelete(productId);
		if (!deletedProduct) {
			return res.status(404).json({ message: "Product not found." });
		}

		// Remove product reference from the respective user/charity
		await User.updateMany(
			{ listedProducts: productId },
			{ $pull: { listedProducts: productId } },
		);
		await Charity.updateMany(
			{ listedProducts: productId },
			{ $pull: { listedProducts: productId } },
		);

		return res.status(200).json({ message: "Product deleted successfully." });
	} catch (error) {
		console.error("Error deleting product:", error);
		return res.status(500).json({ message: "Failed to delete product." });
	}
};


// Get role-based product listings (USER or CHARITY)
export const getRoleBasedListings = async (req, res) => {
	const { userId, role } = req.user;
	const { status, isArchived } = req.query;

	try {
		const query = {
			isArchived: isArchived === "true" ? true : false,
		};

		if (role === "USER") {
			query.seller = userId;
		} else if (isCharityAccountRole(role)) {
			const charityId = resolveCharityId(req.user);
			query.$or = [{ charity: charityId }, { seller: charityId }];
		} else {
			return res.status(403).json({ message: "Access denied. Invalid role." });
		}

		if (status) {
			query.status = status; // Filter by status if provided
		}

		const products = await Product.find(query)
			.populate("seller", "firstName lastName profileImage addresses")
			.populate("charity", "charityName profileImage addresses")
			.sort({ createdAt: -1 });

		const productsWithAddress = products.map(product => ({
			...product.toObject(),
			id: product._id,
			name: product.name,
			additionalInfo: product.additionalInfo,
			price: product.price,
			charityProfit: product.charityProfit,
			description: product.additionalInfo,
			selectedCharityName: product.selectedCharityName,
            selectedCharityId: product.selectedCharityId, 
			images: product.images,
			category: product.category,
			subcategory: product.subcategory,
			condition: product.condition,
			brand: product.brand,
			material: product.material,
			color: product.color,
			size: product.size,
			status: product.status,
			socialPosting: product.socialPosting,
			videos: product.videos,
			dimensions: {
				height: product.dimensions?.height || null,
				width: product.dimensions?.width || null,
				depth: product.dimensions?.depth || null,
			},
			createdAt: product.createdAt,
			seller: {
				firstName: product.seller?.firstName,
				lastName: product.seller?.lastName,
				profileImage: product.seller?.profileImage,
				address: product.seller?.addresses?.[0], // Include default address
			},
			charity: {
				charityName: product.charity?.charityName,
				charityID: product.charity?.charityID,
				profileImage: product.charity?.profileImage,
				address: product.charity?.addresses?.[0],
			},
		}));

		return res.status(200).json({ products: productsWithAddress });
	} catch (error) {
		console.error("Error fetching listings:", error);
		res.status(500).json({ message: "Failed to fetch listings." });
	}
};

export const getPendingReviewProducts = async (req, res) => {
	try {
		const products = await Product.find({ status: "PENDING_REVIEW", isArchived: false })
			.populate("seller", "firstName lastName email profileImage")
			.populate("charity", "charityName email profileImage")
			.sort({ createdAt: -1 });

		return res.status(200).json({ products });
	} catch (error) {
		console.error("Error fetching pending products:", error);
		return res.status(500).json({ message: "Failed to fetch pending products." });
	}
};

export const reviewProduct = async (req, res) => {
	try {
		const { productId } = req.params;
		const { action, reason, socialPosting } = req.body;

		if (!["approve", "reject"].includes(action)) {
			return res.status(400).json({ message: "Action must be approve or reject." });
		}

		const product = await Product.findById(productId);
		if (!product) {
			return res.status(404).json({ message: "Product not found." });
		}

		if (product.status !== "PENDING_REVIEW") {
			return res.status(400).json({ message: "Product is not pending review." });
		}

		if (action === "approve") {
			if (socialPosting !== undefined) {
				product.socialPosting = parseSocialPostingInput(socialPosting);
			}
			product.status = "LIVE";
			await product.save();

			if (product.selectedCharityId) {
				const sellerProfile = product.seller
					? await User.findById(product.seller).select("firstName lastName")
					: await Charity.findById(product.charity).select("charityName");
				const sellerName = sellerProfile?.charityName
					? sellerProfile.charityName
					: `${sellerProfile?.firstName || ""} ${sellerProfile?.lastName || ""}`.trim();

				await notifyCharityNewListing({
					charityId: product.selectedCharityId,
					productId: product._id,
					productName: product.name,
					sellerName,
				});
			}

			queueAutoPostNewListing(product).catch((err) =>
				console.error("Social auto-post queue failed:", err),
			);
			queueCreatorSocialPost("product", product._id).catch((err) =>
				console.error("Creator social queue failed:", err),
			);

			if (product.seller) {
				const seller = await User.findById(product.seller).select("email firstName");
				if (seller?.email) {
					fireMarketingEvent(JOURNEY_EVENTS.PRODUCT_APPROVED, {
						email: seller.email,
						productId: product._id.toString(),
						productName: product.name,
						firstName: seller.firstName,
					});
				}
			}

			return res.status(200).json({ message: "Product approved and is now live.", product });
		}

		product.status = "DRAFT";
		if (reason) {
			product.additionalInfo = `${product.additionalInfo || ""}\n\n[Admin rejection]: ${reason}`.trim();
		}
		await product.save();

		return res.status(200).json({ message: "Product rejected and returned to draft.", product });
	} catch (error) {
		console.error("Error reviewing product:", error);
		return res.status(500).json({ message: "Failed to review product." });
	}
};

export const updateProductSocialPosting = async (req, res) => {
	try {
		const { productId } = req.params;
		const userId = req.user?.userId;
		const isCharity = req.user?.role === "CHARITY";

		const product = await Product.findById(productId);
		if (!product) {
			return res.status(404).json({ message: "Product not found" });
		}

		const isOwner = isCharity
			? product.charity?.toString() === userId
			: product.seller?.toString() === userId;

		const isAdmin = isAdminUser(req.user?.role);

		if (!isOwner && !isAdmin) {
			return res.status(403).json({ message: "Unauthorized to update this product" });
		}

		product.socialPosting = parseSocialPostingInput(req.body);
		await product.save();

		return res.status(200).json({
			message: "Social posting preferences updated",
			socialPosting: product.socialPosting,
			product,
		});
	} catch (error) {
		console.error("Error updating social posting preferences:", error);
		return res.status(500).json({ message: "Failed to update social posting preferences." });
	}
};

export const searchSuggest = async (req, res) => {
	try {
		const { q = "", limit = 8 } = req.query;
		if (!q || String(q).trim().length < 2) {
			return res.status(200).json({ suggestions: [] });
		}
		// escaped: a raw RegExp from user input could throw or be slow
		const regex = new RegExp(String(q).trim().slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
		const products = await Product.find({
			$and: [
				{ status: "LIVE", isArchived: false, $or: [{ name: regex }, { brand: regex }, { category: regex }] },
				marketFilter(requestMarket(req)) || {},
			],
		})
			.select("name brand category price currency market images slug")
			.limit(Math.min(20, Number(limit) || 8));
		res.status(200).json({ suggestions: products });
	} catch (error) {
		res.status(500).json({ message: "Search suggest failed." });
	}
};

export const setProductPromoted = async (req, res) => {
	try {
		const { productId } = req.params;
		const { isPromoted } = req.body;
		if (typeof isPromoted !== "boolean") {
			return res.status(400).json({ message: "isPromoted boolean required." });
		}
		const product = await Product.findByIdAndUpdate(
			productId,
			{ isPromoted },
			{ new: true },
		);
		if (!product) return res.status(404).json({ message: "Product not found." });
		res.status(200).json({ message: "Promoted status updated.", product });
	} catch (error) {
		res.status(500).json({ message: "Failed to update promoted status." });
	}
};

export const getEbayAffiliateFeed = async (req, res) => {
	try {
		const { fetchEbayCuratedFeed } = await import("../../services/ebayAffiliate.service.js");
		const { limit, offset } = req.query;
		const items = await fetchEbayCuratedFeed({
			limit: parseInt(limit, 10) || 50,
			offset: parseInt(offset, 10) || 0,
		});
		return res.status(200).json({ items });
	} catch (error) {
		console.error("eBay affiliate feed error:", error);
		return res.status(500).json({ message: error.message || "Failed to fetch eBay affiliate feed." });
	}
};

export const bulkCreateProducts = async (req, res) => {
	const { products: items, status: requestedBulkStatus = "PENDING_REVIEW" } = req.body;
	const { userId, role } = req.user;

	if (!Array.isArray(items) || items.length === 0) {
		return res.status(400).json({ message: "A products array is required." });
	}
	if (items.length > 50) {
		return res.status(400).json({ message: "Maximum 50 products per bulk upload." });
	}

	const { CHARITY_SHARE_RATE } = await import("../../constants/platformPolicy.js");
	const created = [];
	const failed = [];

	let charityId = null;
	if (role === "CHARITY") {
		charityId = userId;
	}

	for (let i = 0; i < items.length; i++) {
		const item = items[i];
		try {
			const { name, price, category, charity, subcategory, condition, brand, quantity, size } = item;

			if (!name || price == null || !category) {
				throw new Error("name, price, and category are required");
			}

			const numericPrice = parseFloat(price);
			if (Number.isNaN(numericPrice) || numericPrice < 1) {
				throw new Error("price must be at least 1");
			}

			const parsedQuantity = Math.max(1, parseInt(quantity, 10) || 1);
			let itemCharityId = charityId;
			if (role === "USER") {
				if (!charity && requestedBulkStatus !== "DRAFT") {
					throw new Error("charity is required for USER listings");
				}
				itemCharityId = charity || null;
			}

			let finalStatus = requestedBulkStatus;
			if (finalStatus === "LIVE") {
				finalStatus = "PENDING_REVIEW";
			}

			const charityProfit =
				item.charityProfit != null
					? parseFloat(item.charityProfit)
					: numericPrice * CHARITY_SHARE_RATE;

			const product = new Product({
				name,
				slug: await buildUniqueProductSlug(name),
				price: numericPrice,
				charityProfit,
				category,
				subcategory: subcategory || "",
				condition: condition || "",
				brand: brand || "",
				size: size || "",
				charity: itemCharityId,
				seller: userId,
				quantity: parsedQuantity,
				stockRemaining: parsedQuantity,
				status: finalStatus,
				isArchived: false,
				images: [],
				additionalInfo: item.additionalInfo || "",
			});

			const saved = await product.save();
			const model = role === "USER" ? User : Charity;
			await model.findByIdAndUpdate(userId, {
				$push: { listedProducts: saved._id },
			});
			created.push(saved);
		} catch (err) {
			failed.push({ row: i + 1, name: item?.name, error: err.message });
		}
	}

	return res.status(201).json({
		message: `${created.length} product(s) submitted. ${failed.length} failed.`,
		createdCount: created.length,
		failedCount: failed.length,
		created,
		failed,
	});
};

/**
 * Affiliate hand-off. Counts the click and returns (POST) or redirects to (GET)
 * the partner URL. GET /products/:productId/go is safe to put in shares and
 * the iOS app; POST /products/:productId/affiliate-click suits beacons.
 */
const findAffiliateTarget = async productId => {
	if (!mongoose.Types.ObjectId.isValid(productId)) return null;
	const product = await Product.findById(productId).select("affiliateUrl ebayAffiliateUrl ebayItemId checkoutMode status isArchived").lean();
	if (!isAffiliateProduct(product)) return null;
	Product.updateOne({ _id: productId }, { $inc: { affiliateClicks: 1 } }).catch(() => {});
	return affiliateOutUrl(product);
};

export const trackAffiliateClick = async (req, res) => {
	try {
		const url = await findAffiliateTarget(req.params.productId);
		if (!url) return res.status(404).json({ message: "Not an affiliate product." });
		return res.json({ url });
	} catch {
		return res.status(500).json({ message: "Could not open the partner site." });
	}
};

export const goToAffiliate = async (req, res) => {
	try {
		const url = await findAffiliateTarget(req.params.productId);
		if (!url) return res.redirect(302, `${process.env.FRONTEND_BASE_URL || "https://www.angelpage.shop"}/product`);
		res.set("Cache-Control", "no-store");
		res.set("X-Robots-Tag", "noindex, nofollow");
		return res.redirect(302, url);
	} catch {
		return res.status(500).json({ message: "Could not open the partner site." });
	}
};


/** POST /products/admin/backfill-markets: give older items a market + currency (batches of 5000). */
export const backfillMarkets = async (_req, res) => {
	try {
		const result = await backfillProductMarkets({ limit: 5000 });
		return res.json({ success: true, ...result });
	} catch (error) {
		return res.status(500).json({ message: "Backfill failed." });
	}
};


/**
 * GET /products/feed?market=US|GB|CA&limit=&page=
 * Lean catalogue for shopping feeds (Google Merchant Center), sitemaps and AI
 * agents: live, in-stock items of one market with price, currency, who sells
 * it, deal and the partner link for store items.
 */
export const getProductFeed = async (req, res) => {
	try {
		const market = requestMarket(req) || "US";
		const limit = Math.min(5000, Math.max(1, Number(req.query.limit) || 1000));
		const page = Math.max(1, Number(req.query.page) || 1);
		const query = {
			$and: [
				{ status: "LIVE", isArchived: false, isDemo: { $ne: true }, price: { $gt: 0 } },
				{ $or: [{ stockRemaining: { $gt: 0 } }, { stockRemaining: { $exists: false } }, { checkoutMode: { $in: ["ebay_redirect", "affiliate_redirect"] } }] },
				marketFilter(market),
			],
		};
		const [docs, total, adminIds] = await Promise.all([
			Product.find(query)
				.select("name slug additionalInfo price compareAtPrice previousPrice priceDroppedAt currency market images brand condition category subcategory color size checkoutMode affiliateUrl ebayAffiliateUrl ebayItemId affiliateStoreName seller charity updatedAt")
				.populate("charity", "charityName storefrontId")
				.sort({ _id: 1 })
				.skip((page - 1) * limit)
				.limit(limit),
			Product.countDocuments(query),
			adminIdSet(),
		]);
		const items = docs.map(d => {
			const origin = productOrigin(d, { adminIds, sellerId: rawSellerId(d) });
			return {
				id: String(d._id),
				slug: d.slug || String(d._id),
				title: d.name,
				description: String(d.additionalInfo || "").slice(0, 4000),
				price: Number(d.price),
				currency: d.currency || MARKET_CURRENCY[d.market] || "USD",
				market: d.market || "US",
				deal: dealInfo(d),
				images: (d.images || []).map(i => i.url).filter(Boolean).slice(0, 10),
				brand: d.brand || "",
				condition: d.condition || "",
				category: d.category || "",
				subcategory: d.subcategory || "",
				color: d.color || "",
				size: d.size || "",
				origin,
				outboundUrl: origin.partner ? affiliateOutUrl(d) : null,
				updatedAt: d.updatedAt,
			};
		});
		res.set("Cache-Control", "public, max-age=900");
		return res.json({ market, total, page, limit, items });
	} catch (error) {
		console.error("feed:", error);
		return res.status(500).json({ message: "Failed to build the feed." });
	}
};
