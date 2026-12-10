"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getProductFeed = exports.backfillMarkets = exports.goToAffiliate = exports.trackAffiliateClick = exports.bulkCreateProducts = exports.getEbayAffiliateFeed = exports.setProductPromoted = exports.searchSuggest = exports.updateProductSocialPosting = exports.reviewProduct = exports.getPendingReviewProducts = exports.getRoleBasedListings = exports.deleteProduct = exports.getDraftProducts = exports.relistProduct = exports.archiveProduct = exports.editProduct = exports.getListingProducts = exports.getProductDetails = exports.getRelatedProducts = exports.getProductsByLatest = exports.getCategoryProducts = exports.getProductsByCategory = exports.getProductSitemap = exports.getOriginCounts = exports.getAllProducts = exports.createProduct = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const affiliateUrl_js_1 = require("../../utils/affiliateUrl.js");
// import { Request, Response } from "express";
const Product_model_1 = __importDefault(require("../../models/Product.model"));
const charityAccess_js_1 = require("../../utils/charityAccess.js");
const User_model_1 = __importDefault(require("../../models/User.model"));
const Charity_model_1 = __importDefault(require("../../models/Charity.model"));
const socialPosting_service_js_1 = require("../../services/socialPosting.service.js");
const socialPosts_controller_js_1 = require("../../api/social/socialPosts.controller.js");
const creatorSocialPost_service_js_1 = require("../../services/creatorSocialPost.service.js");
const productReviews_controller_js_1 = require("./productReviews.controller.js");
const marketingJourneys_service_js_1 = require("../../services/marketingJourneys.service.js");
const notifyCharity_1 = require("../../utils/notifyCharity");
const cloudinary_1 = __importDefault(require("../../config/cloudinary"));
const productSlug_js_1 = require("../../utils/productSlug.js");
const profitSplit_js_1 = require("../../utils/profitSplit.js");
const sellingMode_js_1 = require("../../utils/sellingMode.js");
const productSearch_service_js_1 = require("../../services/productSearch.service.js");
const productMarket_js_1 = require("../../utils/productMarket.js");
const productOrigin_js_1 = require("../../utils/productOrigin.js");
const parseSellAreas = (raw) => {
    if (!raw)
        return [];
    if (Array.isArray(raw))
        return raw.map(String).filter(Boolean);
    if (typeof raw === "string") {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed))
                return parsed.map(String).filter(Boolean);
        }
        catch (_a) {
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
const createProduct = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    const { name, price, charityProfit, category, charity, additionalInfo, subcategory, condition, brand, material, color, size, weight, dimensions, selectedCharityName, selectedCharityId, status, quantity, socialPosting, crossPost, sellerSharePercent, fulfillmentType, sellAreas, sellingMode, affiliateUrl, storeName, } = req.body;
    const { userId, role } = req.user;
    const isLink = (0, sellingMode_js_1.parseSellingMode)(sellingMode) === "link";
    const modeFields = (0, sellingMode_js_1.sellingModeFields)({ sellingMode, affiliateUrl, storeName });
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
                }
                catch (err) {
                    return res.status(400).json({
                        message: "Invalid dimensions format. It must be a valid JSON object.",
                    });
                }
            }
            else if (typeof dimensions === "object") {
                parsedDimensions = dimensions;
            }
            else {
                return res.status(400).json({
                    message: "Invalid dimensions format. It must be an object or a JSON string.",
                });
            }
        }
        // Handle file uploads (images + optional videos)
        const images = [];
        const videos = [];
        const imageFiles = ((_a = req.files) === null || _a === void 0 ? void 0 : _a.images)
            ? (Array.isArray(req.files.images) ? req.files.images : [req.files.images])
            : Array.isArray(req.files)
                ? req.files
                : [];
        const videoFiles = ((_b = req.files) === null || _b === void 0 ? void 0 : _b.videos)
            ? (Array.isArray(req.files.videos) ? req.files.videos : [req.files.videos])
            : [];
        for (const file of imageFiles) {
            const result = yield cloudinary_1.default.uploader.upload(file.path, {
                folder: "products",
            });
            images.push({ url: result.secure_url, altText: name || "" });
        }
        for (const file of videoFiles) {
            const result = yield cloudinary_1.default.uploader.upload(file.path, {
                folder: "products/videos",
                resource_type: "video",
            });
            videos.push({ url: result.secure_url, altText: name || "" });
        }
        // Branded catalogue photos are already on Cloudinary. Accept only those URLs.
        if ((_c = req.body) === null || _c === void 0 ? void 0 : _c.imageUrls) {
            let remote = req.body.imageUrls;
            if (typeof remote === "string") {
                try {
                    remote = JSON.parse(remote);
                }
                catch (_d) {
                    remote = [];
                }
            }
            if (Array.isArray(remote)) {
                for (const url of remote) {
                    if (typeof url === "string" &&
                        url.startsWith("https://res.cloudinary.com/")) {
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
        }
        else if (role === "CHARITY") {
            charityId = userId;
        }
        const parsedQuantity = Math.max(1, parseInt(quantity, 10) || 1);
        const requestedStatus = status || "DRAFT";
        let finalStatus = requestedStatus;
        if (requestedStatus === "LIVE") {
            finalStatus = "PENDING_REVIEW";
        }
        const slug = yield (0, productSlug_js_1.buildUniqueProductSlug)(name);
        const numericPrice = parseFloat(price);
        const sharePct = Math.min(100, Math.max(0, parseFloat(sellerSharePercent) || 0));
        const split = (0, profitSplit_js_1.calculateProfitSplit)(numericPrice, sharePct);
        const resolvedFulfillment = parseFulfillmentType(fulfillmentType);
        const resolvedAreas = parseSellAreas(sellAreas);
        if (!isLink && resolvedFulfillment === "local_only" && resolvedAreas.length === 0) {
            return res.status(400).json({
                message: "Add at least one area for local-only listings.",
            });
        }
        if (!isLink &&
            resolvedFulfillment === "uk_shipping" &&
            finalStatus !== "DRAFT" &&
            (!weight || !(parsedDimensions === null || parsedDimensions === void 0 ? void 0 : parsedDimensions.height) || !(parsedDimensions === null || parsedDimensions === void 0 ? void 0 : parsedDimensions.width))) {
            return res.status(400).json({
                message: "Weight and package dimensions are required for UK shipping listings.",
            });
        }
        // Create a new product
        const newProduct = new Product_model_1.default(Object.assign(Object.assign({ name,
            slug,
            price, charityProfit: split.charityProfit, sellerSharePercent: sharePct, sellerProfit: split.sellerProfit, fulfillmentType: resolvedFulfillment, sellAreas: resolvedAreas, category, charity: charityId, additionalInfo,
            subcategory,
            condition,
            brand,
            material,
            color,
            size,
            weight, dimensions: parsedDimensions, selectedCharityName,
            selectedCharityId, seller: userId, images,
            videos, quantity: parsedQuantity, stockRemaining: parsedQuantity, status: finalStatus, isArchived: false, socialPosting: (0, socialPosting_service_js_1.parseSocialPostingInput)(socialPosting), crossPost: (0, creatorSocialPost_service_js_1.parseCrossPost)(crossPost, creatorSocialPost_service_js_1.PRODUCT_TARGETS), source: "angelpage" }, (modeFields.error ? { checkoutMode: "stripe" } : modeFields)), (isLink ? { charityProfit: 0, sellerProfit: 0 } : {})));
        const savedProduct = yield newProduct.save();
        if (finalStatus === "LIVE") {
            (0, creatorSocialPost_service_js_1.queueCreatorSocialPost)("product", savedProduct._id).catch((err) => console.error("Creator social queue failed:", err));
        }
        // Add the product to the respective user or charity's listedProducts
        const model = role === "USER" ? User_model_1.default : Charity_model_1.default;
        yield model.findByIdAndUpdate(userId, {
            $push: { listedProducts: savedProduct._id },
        });
        // If the product is associated with a selected charity, add it to their listedProducts
        if (selectedCharityId) {
            yield Charity_model_1.default.findByIdAndUpdate(selectedCharityId, {
                $push: { listedProducts: savedProduct._id },
            });
        }
        if (selectedCharityId && finalStatus === "LIVE") {
            const sellerProfile = role === "USER"
                ? yield User_model_1.default.findById(userId).select("firstName lastName")
                : yield Charity_model_1.default.findById(userId).select("charityName firstName");
            const sellerName = role === "CHARITY"
                ? sellerProfile === null || sellerProfile === void 0 ? void 0 : sellerProfile.charityName
                : `${(sellerProfile === null || sellerProfile === void 0 ? void 0 : sellerProfile.firstName) || ""} ${(sellerProfile === null || sellerProfile === void 0 ? void 0 : sellerProfile.lastName) || ""}`.trim();
            yield (0, notifyCharity_1.notifyCharityNewListing)({
                charityId: selectedCharityId,
                productId: savedProduct._id,
                productName: name,
                sellerName,
            });
        }
        return res.status(201).json({
            message: finalStatus === "PENDING_REVIEW"
                ? "Product submitted for admin review. It will go live once approved."
                : "Product created successfully",
            product: savedProduct,
        });
    }
    catch (error) {
        console.error("Error creating product:", error);
        return res.status(500).json({ message: "Failed to create product." });
    }
});
exports.createProduct = createProduct;
// Fetch all products (public access)
/**
 * Public catalogue. Old callers (no params) still get every live item.
 * Filters: ?origin=amazon,ebay,store,charity,seller,angelpage  ?deals=true
 *   ?q=  ?category=  ?subcategory=  ?minPrice=  ?maxPrice=  ?condition=
 *   ?sort=newest|price_asc|price_desc|deals  ?page=  ?limit=  ?promoted=true
 * Every product carries `origin` (who sells it) and `deal` (was price, % off).
 */
const getAllProducts = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { isArchived, status, promoted, origin, deals, q, category, subcategory, minPrice, maxPrice, condition, sort, page, limit } = req.query;
    const filtered = Boolean(origin || deals || q || category || minPrice || maxPrice || condition || sort || page || limit);
    try {
        const result = yield (0, productSearch_service_js_1.searchProducts)({
            market: (0, productMarket_js_1.requestMarket)(req),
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
        return res.status(200).json(Object.assign({ products: result.products }, (filtered ? { total: result.total, page: result.page, limit: result.limit } : {})));
    }
    catch (error) {
        console.error("Error fetching all products:", error);
        return res.status(500).json({ message: "Failed to fetch all products." });
    }
});
exports.getAllProducts = getAllProducts;
/** GET /products/origins: how many live items each source has (listing filter counts). */
const getOriginCounts = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const out = {};
        const base = [{ status: "LIVE", isArchived: false }, (0, productMarket_js_1.marketFilter)((0, productMarket_js_1.requestMarket)(req))].filter(Boolean);
        for (const o of productOrigin_js_1.ORIGINS) {
            const oq = yield (0, productOrigin_js_1.originQuery)(o);
            out[o] = yield Product_model_1.default.countDocuments({ $and: [...base, oq] });
        }
        out.deals = yield Product_model_1.default.countDocuments({ $and: [...base, (0, productOrigin_js_1.dealQuery)()] });
        return res.json({ counts: out });
    }
    catch (error) {
        return res.status(500).json({ message: "Failed to count sources." });
    }
});
exports.getOriginCounts = getOriginCounts;
/**
 * Lean public product URLs for the sitemap: live, not archived, in stock.
 *   ?page=&limit=            (limit ≤ 10000, default 5000)
 *   ?category=women          one category (lets the frontend batch sitemaps by topic)
 *   ?excludeCategories=a,b   everything outside the known categories
 * Sorted by _id so items do not move between sitemap files when edited.
 * Returns the first three image URLs for image sitemaps; echoes `category`
 * so the frontend can tell this version supports filtering.
 */
const getProductSitemap = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const limit = Math.min(10000, Math.max(1, Number(req.query.limit) || 5000));
        const page = Math.max(1, Number(req.query.page) || 1);
        const category = typeof req.query.category === "string" ? req.query.category.trim().toLowerCase() : "";
        const exclude = typeof req.query.excludeCategories === "string"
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
        if (category)
            filter.category = { $regex: `^${category.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" };
        else if (exclude.length)
            filter.category = { $nin: exclude.flatMap((c) => [c, c.charAt(0).toUpperCase() + c.slice(1)]) };
        const total = yield Product_model_1.default.countDocuments(filter);
        const products = yield Product_model_1.default.find(filter)
            .select("slug updatedAt images.url")
            .sort({ _id: 1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean();
        return res.status(200).json(Object.assign({ products: products.map((product) => ({
                slug: product.slug || String(product._id),
                updatedAt: product.updatedAt,
                images: (product.images || [])
                    .map((image) => image === null || image === void 0 ? void 0 : image.url)
                    .filter(Boolean)
                    .slice(0, 3),
            })), total,
            page, pages: Math.max(1, Math.ceil(total / limit) || 1) }, (category ? { category } : {})));
    }
    catch (error) {
        console.error("Error building product sitemap:", error);
        return res.status(500).json({ message: "Failed to build product sitemap." });
    }
});
exports.getProductSitemap = getProductSitemap;
// Fetch products by category (public access)
const getProductsByCategory = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { category } = req.params;
    const { isArchived, status } = req.query;
    try {
        const query = Object.assign(Object.assign(Object.assign({ category }, (isArchived !== undefined && { isArchived: isArchived === 'true' })), (status && { status })), ((0, productMarket_js_1.marketFilter)((0, productMarket_js_1.requestMarket)(req)) || {}));
        const products = yield Product_model_1.default.find(query)
            .populate("seller", "firstName lastName userName profileImage  addresses charityName")
            .populate("charity", "charityName charityID profileImage   addresses")
            .sort({ isDemo: 1, createdAt: -1 }); // Sort products by the latest creation date
        if (!products || products.length === 0) {
            return res.status(404).json({ message: "No products found for this category." });
        }
        const adminIds = yield (0, productOrigin_js_1.adminIdSet)();
        const productsWithAddress = products.map(product => (0, productSearch_service_js_1.shapeProduct)(product, adminIds));
        return res.status(200).json({ products: productsWithAddress });
    }
    catch (error) {
        console.error("Error fetching products by category:", error);
        return res.status(500).json({ message: "Failed to fetch products by category." });
    }
});
exports.getProductsByCategory = getProductsByCategory;
// Fetch products by category or subcategory (public access)
const getCategoryProducts = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { category, subcategory } = req.query; // Extract category and subcategory from query parameters
    const { isArchived, status } = req.query; // Optional query to handle archived state
    try {
        const query = Object.assign({}, (status && { status })); // Initialize query object
        const exact = value => ({
            $regex: `^${String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
            $options: "i",
        });
        if (category)
            query.category = exact(category);
        if (subcategory)
            query.subcategory = exact(subcategory);
        Object.assign(query, (0, productMarket_js_1.marketFilter)((0, productMarket_js_1.requestMarket)(req)) || {});
        if (isArchived !== undefined) {
            query.isArchived = isArchived === "true"; // Handle archived filter
        }
        else {
            query.isArchived = false; // Default to showing only active products
        }
        const products = yield Product_model_1.default.find(query)
            .populate("seller", "firstName lastName userName profileImage  addresses charityName")
            .populate("charity", "charityName charityID profileImage   addresses")
            .sort({ isDemo: 1, createdAt: -1 }); // Sort by creation date (newest first)
        if (!products || products.length === 0) {
            return res.status(200).json({ products: [] });
        }
        const adminIds = yield (0, productOrigin_js_1.adminIdSet)();
        const productsWithAddress = products.map(product => (0, productSearch_service_js_1.shapeProduct)(product, adminIds));
        return res.status(200).json({ products: productsWithAddress });
    }
    catch (error) {
        console.error("Error fetching category products:", error);
        return res.status(500).json({ message: "Failed to fetch category products." });
    }
});
exports.getCategoryProducts = getCategoryProducts;
// Fetch latest 10 products (public access)
const getProductsByLatest = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const products = yield Product_model_1.default.find(Object.assign({ isArchived: false, status: "LIVE" }, ((0, productMarket_js_1.marketFilter)((0, productMarket_js_1.requestMarket)(req)) || {})))
            .populate("seller", "firstName lastName userName profileImage  addresses charityName")
            .populate("charity", "charityName charityID profileImage   addresses")
            .sort({ isDemo: 1, createdAt: -1 })
            .limit(10);
        if (!products || products.length === 0) {
            return res.status(404).json({ message: "No products found." });
        }
        const adminIds = yield (0, productOrigin_js_1.adminIdSet)();
        const productsWithAddress = products.map(product => (0, productSearch_service_js_1.shapeProduct)(product, adminIds));
        return res.status(200).json({ products: productsWithAddress });
    }
    catch (error) {
        console.error("Error fetching latest products:", error);
        return res.status(500).json({ message: "Failed to fetch latest products." });
    }
});
exports.getProductsByLatest = getProductsByLatest;
// Controller for fetching related products
const getRelatedProducts = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { category } = req.query;
    try {
        const products = yield Product_model_1.default.find(Object.assign({ category, isArchived: false, status: "LIVE" }, ((0, productMarket_js_1.marketFilter)((0, productMarket_js_1.requestMarket)(req)) || {})))
            .sort({ isDemo: 1, createdAt: -1 })
            .limit(10)
            .populate('charity', 'charityName profileImage');
        if (!products.length) {
            return res.status(404).json({ message: 'No related products found.' });
        }
        const adminIds = yield (0, productOrigin_js_1.adminIdSet)();
        const productsWithAddress = products.map(product => (0, productSearch_service_js_1.shapeProduct)(product, adminIds));
        return res.status(200).json({ products: productsWithAddress });
    }
    catch (err) {
        console.error('Error fetching related products:', err);
        res.status(500).json({ message: 'Failed to fetch related products.' });
    }
});
exports.getRelatedProducts = getRelatedProducts;
// Get Product Details (Public Access)
const getProductDetails = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0, _1;
    const { productId } = req.params;
    try {
        const product = yield Product_model_1.default.findOne((0, productSlug_js_1.resolveProductLookup)(productId))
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
        }
        else if (product.charity) {
            sellerType = "CHARITY";
        }
        // Return product details with charity and seller info
        const reviewSummary = yield (0, productReviews_controller_js_1.getReviewSummaryForProduct)(resolvedId);
        return res.status(200).json({
            product: {
                id: product._id,
                slug: product.slug,
                name: product.name,
                additionalInfo: product.additionalInfo,
                price: product.price,
                charityProfit: product.charityProfit,
                sellerSharePercent: (_a = product.sellerSharePercent) !== null && _a !== void 0 ? _a : 0,
                sellerProfit: (_b = product.sellerProfit) !== null && _b !== void 0 ? _b : 0,
                fulfillmentType: product.fulfillmentType || "uk_shipping",
                sellAreas: product.sellAreas || [],
                description: product.additionalInfo,
                images: product.images,
                videos: product.videos || [],
                checkoutMode: product.checkoutMode || "stripe",
                ebayItemId: product.ebayItemId,
                ebayAffiliateUrl: product.ebayAffiliateUrl || (product.ebayItemId ? (0, affiliateUrl_js_1.affiliateOutUrl)(product) : null),
                affiliateUrl: product.affiliateUrl || null,
                affiliateStoreName: product.affiliateStoreName || null,
                outboundUrl: (0, affiliateUrl_js_1.affiliateOutUrl)(product),
                market: product.market || "US",
                currency: product.currency || productMarket_js_1.MARKET_CURRENCY[product.market] || "USD",
                compareAtPrice: (_c = product.compareAtPrice) !== null && _c !== void 0 ? _c : null,
                previousPrice: (_d = product.previousPrice) !== null && _d !== void 0 ? _d : null,
                priceDroppedAt: (_e = product.priceDroppedAt) !== null && _e !== void 0 ? _e : null,
                deal: (0, productOrigin_js_1.dealInfo)(product),
                origin: (0, productOrigin_js_1.productOrigin)(product, { adminIds: yield (0, productOrigin_js_1.adminIdSet)(), sellerId: (0, productOrigin_js_1.rawSellerId)(product) }),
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
                    height: ((_f = product.dimensions) === null || _f === void 0 ? void 0 : _f.height) || null,
                    width: ((_g = product.dimensions) === null || _g === void 0 ? void 0 : _g.width) || null,
                    depth: ((_h = product.dimensions) === null || _h === void 0 ? void 0 : _h.depth) || null,
                },
                createdAt: product.createdAt,
                charity: {
                    id: (_j = product.charity) === null || _j === void 0 ? void 0 : _j._id,
                    charityName: (_k = product.charity) === null || _k === void 0 ? void 0 : _k.charityName,
                    charityID: (_l = product.charity) === null || _l === void 0 ? void 0 : _l.charityID,
                    storefrontId: (_m = product.charity) === null || _m === void 0 ? void 0 : _m.storefrontId,
                    profileImage: (_o = product.charity) === null || _o === void 0 ? void 0 : _o.profileImage,
                    address: (_q = (_p = product.charity) === null || _p === void 0 ? void 0 : _p.addresses) === null || _q === void 0 ? void 0 : _q[0],
                },
                sellerType,
                seller: {
                    id: ((_r = product.seller) === null || _r === void 0 ? void 0 : _r._id) || ((_s = product.charity) === null || _s === void 0 ? void 0 : _s._id),
                    firstName: (_t = product.seller) === null || _t === void 0 ? void 0 : _t.firstName,
                    lastName: (_u = product.seller) === null || _u === void 0 ? void 0 : _u.lastName,
                    charityName: (_v = product.charity) === null || _v === void 0 ? void 0 : _v.charityName,
                    profileImage: ((_w = product.seller) === null || _w === void 0 ? void 0 : _w.profileImage) || ((_x = product.charity) === null || _x === void 0 ? void 0 : _x.profileImage),
                    address: ((_z = (_y = product.seller) === null || _y === void 0 ? void 0 : _y.addresses) === null || _z === void 0 ? void 0 : _z[0]) || ((_1 = (_0 = product.charity) === null || _0 === void 0 ? void 0 : _0.addresses) === null || _1 === void 0 ? void 0 : _1[0]),
                },
            },
        });
    }
    catch (error) {
        console.error("Error fetching product details:", error);
        return res
            .status(500)
            .json({ message: "Failed to fetch product details." });
    }
});
exports.getProductDetails = getProductDetails;
const getListingProducts = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId, role } = req.user;
    const { status, isArchived } = req.query;
    try {
        const query = {
            seller: userId,
        };
        if (status)
            query.status = status; // Filter by status (e.g., DRAFT or LIVE)
        if (isArchived !== undefined)
            query.isArchived = isArchived === "true";
        if (role === "CHARITY") {
            query.$or = [{ seller: userId }, { charity: userId }];
        }
        const products = yield Product_model_1.default.find(query)
            .populate("seller", "firstName lastName userName profileImage  addresses")
            .populate("charity", "charityName charityID profileImage addresses")
            .sort({ createdAt: -1 });
        const adminIds = yield (0, productOrigin_js_1.adminIdSet)();
        const productsWithAddress = products.map(product => (0, productSearch_service_js_1.shapeProduct)(product, adminIds));
        return res.status(200).json({ products: productsWithAddress });
    }
    catch (error) {
        console.error("Error fetching user products:", error);
        res.status(500).json({ message: "Failed to fetch user products." });
    }
});
exports.getListingProducts = getListingProducts;
// Edit a product
const editProduct = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e;
    try {
        const { productId } = req.params;
        const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.userId;
        const isCharity = ((_b = req.user) === null || _b === void 0 ? void 0 : _b.role) === "CHARITY";
        const product = yield Product_model_1.default.findById(productId);
        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }
        // Verify ownership
        const isOwner = isCharity
            ? ((_c = product.charity) === null || _c === void 0 ? void 0 : _c.toString()) === userId
            : ((_d = product.seller) === null || _d === void 0 ? void 0 : _d.toString()) === userId;
        if (!isOwner) {
            return res.status(403).json({ message: "Unauthorized to edit this product" });
        }
        // Allow edits for `DRAFT` or `LIVE` only
        if (product.isArchived) {
            return res.status(400).json({ message: "Cannot edit archived products" });
        }
        const _f = req.body, { socialPosting, crossPost, sellerSharePercent, fulfillmentType, sellAreas, sellingMode, affiliateUrl, storeName, status: requestedStatus } = _f, body = __rest(_f, ["socialPosting", "crossPost", "sellerSharePercent", "fulfillmentType", "sellAreas", "sellingMode", "affiliateUrl", "storeName", "status"]);
        // Only listing content is editable here: ownership, review status,
        // checkout mode, money and counters are never taken from the client.
        const rest = Object.fromEntries(Object.entries(body).filter(([key]) => !sellingMode_js_1.PROTECTED_PRODUCT_FIELDS.includes(key) && !key.startsWith("$")));
        Object.assign(product, rest);
        // members can change which charity their listing supports (for charity
        // accounts `charity` is the owner, so it stays fixed)
        if (!isCharity && body.charity && mongoose_1.default.Types.ObjectId.isValid(String(body.charity))) {
            product.charity = body.charity;
        }
        if (requestedStatus === "DRAFT" && product.status !== "SOLD") {
            product.status = "DRAFT";
        }
        else if (requestedStatus === "LIVE" && product.status !== "LIVE") {
            product.status = "PENDING_REVIEW";
        }
        const editingMode = sellingMode !== undefined;
        if (editingMode && !product.ebayItemId && (!product.source || product.source === "angelpage")) {
            const modeFields = (0, sellingMode_js_1.sellingModeFields)({ sellingMode, affiliateUrl, storeName });
            if (modeFields.error)
                return res.status(400).json({ message: modeFields.error });
            product.checkoutMode = modeFields.checkoutMode;
            product.affiliateUrl = modeFields.affiliateUrl;
            product.affiliateStoreName = modeFields.affiliateStoreName;
        }
        if (sellerSharePercent !== undefined) {
            product.sellerSharePercent = Math.min(100, Math.max(0, parseFloat(sellerSharePercent) || 0));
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
        }
        else if (product.price != null) {
            const split = (0, profitSplit_js_1.calculateProfitSplit)(product.price, (_e = product.sellerSharePercent) !== null && _e !== void 0 ? _e : 0);
            product.charityProfit = split.charityProfit;
            product.sellerProfit = split.sellerProfit;
        }
        if (rest.name && rest.name !== product.name) {
            product.slug = yield (0, productSlug_js_1.buildUniqueProductSlug)(rest.name, product._id);
        }
        if (socialPosting !== undefined) {
            product.socialPosting = (0, socialPosting_service_js_1.parseSocialPostingInput)(socialPosting);
        }
        if (crossPost !== undefined) {
            product.crossPost = (0, creatorSocialPost_service_js_1.parseCrossPost)(crossPost, creatorSocialPost_service_js_1.PRODUCT_TARGETS);
        }
        yield product.save();
        res.status(200).json({ message: "Product updated successfully", product });
    }
    catch (error) {
        console.error("Error editing product:", error);
        res.status(500).json({ message: "Failed to edit product" });
    }
});
exports.editProduct = editProduct;
// Archive (soft delete) a product
const archiveProduct = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d;
    try {
        const { productId } = req.params;
        const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.userId;
        const isCharity = ((_b = req.user) === null || _b === void 0 ? void 0 : _b.role) === "CHARITY";
        const product = yield Product_model_1.default.findById(productId);
        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }
        const isOwner = isCharity
            ? ((_c = product.charity) === null || _c === void 0 ? void 0 : _c.toString()) === userId
            : ((_d = product.seller) === null || _d === void 0 ? void 0 : _d.toString()) === userId;
        if (!isOwner) {
            return res.status(403).json({ message: "Unauthorized to archive this product" });
        }
        product.status = "REMOVED";
        product.isArchived = true;
        yield product.save();
        res.status(200).json({ message: "Product archived successfully", product });
    }
    catch (error) {
        console.error("Error archiving product:", error);
        res.status(500).json({ message: "Failed to archive product" });
    }
});
exports.archiveProduct = archiveProduct;
// Re-list an archived or sold product
const relistProduct = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d;
    try {
        const { productId } = req.params;
        const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.userId;
        const isCharity = ((_b = req.user) === null || _b === void 0 ? void 0 : _b.role) === "CHARITY";
        const { quantity } = req.body;
        const product = yield Product_model_1.default.findById(productId);
        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }
        const isOwner = isCharity
            ? ((_c = product.charity) === null || _c === void 0 ? void 0 : _c.toString()) === userId
            : ((_d = product.seller) === null || _d === void 0 ? void 0 : _d.toString()) === userId;
        if (!isOwner) {
            return res.status(403).json({ message: "Unauthorized to re-list this product" });
        }
        const parsedQuantity = Math.max(1, parseInt(quantity, 10) || product.quantity || 1);
        product.isArchived = false;
        product.status = "PENDING_REVIEW";
        product.quantity = parsedQuantity;
        product.stockRemaining = parsedQuantity;
        yield product.save();
        res.status(200).json({
            message: "Product submitted for admin review before going live",
            product,
        });
    }
    catch (error) {
        console.error("Error re-listing product:", error);
        res.status(500).json({ message: "Failed to re-list product" });
    }
});
exports.relistProduct = relistProduct;
const getDraftProducts = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    try {
        const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.userId;
        const isCharity = ((_b = req.user) === null || _b === void 0 ? void 0 : _b.role) === "CHARITY";
        const query = isCharity
            ? { charity: userId, status: "DRAFT", isArchived: false }
            : { seller: userId, status: "DRAFT", isArchived: false };
        const products = yield Product_model_1.default.find(query);
        res.status(200).json({ products });
    }
    catch (error) {
        console.error("Error fetching draft products:", error);
        res.status(500).json({ message: "Failed to fetch draft products" });
    }
});
exports.getDraftProducts = getDraftProducts;
// Permanently delete a product
const deleteProduct = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { productId } = req.params;
    try {
        const deletedProduct = yield Product_model_1.default.findByIdAndDelete(productId);
        if (!deletedProduct) {
            return res.status(404).json({ message: "Product not found." });
        }
        // Remove product reference from the respective user/charity
        yield User_model_1.default.updateMany({ listedProducts: productId }, { $pull: { listedProducts: productId } });
        yield Charity_model_1.default.updateMany({ listedProducts: productId }, { $pull: { listedProducts: productId } });
        return res.status(200).json({ message: "Product deleted successfully." });
    }
    catch (error) {
        console.error("Error deleting product:", error);
        return res.status(500).json({ message: "Failed to delete product." });
    }
});
exports.deleteProduct = deleteProduct;
// Get role-based product listings (USER or CHARITY)
const getRoleBasedListings = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId, role } = req.user;
    const { status, isArchived } = req.query;
    try {
        const query = {
            isArchived: isArchived === "true" ? true : false,
        };
        if (role === "USER") {
            query.seller = userId;
        }
        else if ((0, charityAccess_js_1.isCharityAccountRole)(role)) {
            const charityId = (0, charityAccess_js_1.resolveCharityId)(req.user);
            query.$or = [{ charity: charityId }, { seller: charityId }];
        }
        else {
            return res.status(403).json({ message: "Access denied. Invalid role." });
        }
        if (status) {
            query.status = status; // Filter by status if provided
        }
        const products = yield Product_model_1.default.find(query)
            .populate("seller", "firstName lastName profileImage addresses")
            .populate("charity", "charityName profileImage addresses")
            .sort({ createdAt: -1 });
        const productsWithAddress = products.map(product => {
            var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o;
            return (Object.assign(Object.assign({}, product.toObject()), { id: product._id, name: product.name, additionalInfo: product.additionalInfo, price: product.price, charityProfit: product.charityProfit, description: product.additionalInfo, selectedCharityName: product.selectedCharityName, selectedCharityId: product.selectedCharityId, images: product.images, category: product.category, subcategory: product.subcategory, condition: product.condition, brand: product.brand, material: product.material, color: product.color, size: product.size, status: product.status, socialPosting: product.socialPosting, videos: product.videos, dimensions: {
                    height: ((_a = product.dimensions) === null || _a === void 0 ? void 0 : _a.height) || null,
                    width: ((_b = product.dimensions) === null || _b === void 0 ? void 0 : _b.width) || null,
                    depth: ((_c = product.dimensions) === null || _c === void 0 ? void 0 : _c.depth) || null,
                }, createdAt: product.createdAt, seller: {
                    firstName: (_d = product.seller) === null || _d === void 0 ? void 0 : _d.firstName,
                    lastName: (_e = product.seller) === null || _e === void 0 ? void 0 : _e.lastName,
                    profileImage: (_f = product.seller) === null || _f === void 0 ? void 0 : _f.profileImage,
                    address: (_h = (_g = product.seller) === null || _g === void 0 ? void 0 : _g.addresses) === null || _h === void 0 ? void 0 : _h[0], // Include default address
                }, charity: {
                    charityName: (_j = product.charity) === null || _j === void 0 ? void 0 : _j.charityName,
                    charityID: (_k = product.charity) === null || _k === void 0 ? void 0 : _k.charityID,
                    profileImage: (_l = product.charity) === null || _l === void 0 ? void 0 : _l.profileImage,
                    address: (_o = (_m = product.charity) === null || _m === void 0 ? void 0 : _m.addresses) === null || _o === void 0 ? void 0 : _o[0],
                } }));
        });
        return res.status(200).json({ products: productsWithAddress });
    }
    catch (error) {
        console.error("Error fetching listings:", error);
        res.status(500).json({ message: "Failed to fetch listings." });
    }
});
exports.getRoleBasedListings = getRoleBasedListings;
const getPendingReviewProducts = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const products = yield Product_model_1.default.find({ status: "PENDING_REVIEW", isArchived: false })
            .populate("seller", "firstName lastName email profileImage")
            .populate("charity", "charityName email profileImage")
            .sort({ createdAt: -1 });
        return res.status(200).json({ products });
    }
    catch (error) {
        console.error("Error fetching pending products:", error);
        return res.status(500).json({ message: "Failed to fetch pending products." });
    }
});
exports.getPendingReviewProducts = getPendingReviewProducts;
const reviewProduct = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { productId } = req.params;
        const { action, reason, socialPosting } = req.body;
        if (!["approve", "reject"].includes(action)) {
            return res.status(400).json({ message: "Action must be approve or reject." });
        }
        const product = yield Product_model_1.default.findById(productId);
        if (!product) {
            return res.status(404).json({ message: "Product not found." });
        }
        if (product.status !== "PENDING_REVIEW") {
            return res.status(400).json({ message: "Product is not pending review." });
        }
        if (action === "approve") {
            if (socialPosting !== undefined) {
                product.socialPosting = (0, socialPosting_service_js_1.parseSocialPostingInput)(socialPosting);
            }
            product.status = "LIVE";
            yield product.save();
            if (product.selectedCharityId) {
                const sellerProfile = product.seller
                    ? yield User_model_1.default.findById(product.seller).select("firstName lastName")
                    : yield Charity_model_1.default.findById(product.charity).select("charityName");
                const sellerName = (sellerProfile === null || sellerProfile === void 0 ? void 0 : sellerProfile.charityName)
                    ? sellerProfile.charityName
                    : `${(sellerProfile === null || sellerProfile === void 0 ? void 0 : sellerProfile.firstName) || ""} ${(sellerProfile === null || sellerProfile === void 0 ? void 0 : sellerProfile.lastName) || ""}`.trim();
                yield (0, notifyCharity_1.notifyCharityNewListing)({
                    charityId: product.selectedCharityId,
                    productId: product._id,
                    productName: product.name,
                    sellerName,
                });
            }
            (0, socialPosts_controller_js_1.queueAutoPostNewListing)(product).catch((err) => console.error("Social auto-post queue failed:", err));
            (0, creatorSocialPost_service_js_1.queueCreatorSocialPost)("product", product._id).catch((err) => console.error("Creator social queue failed:", err));
            if (product.seller) {
                const seller = yield User_model_1.default.findById(product.seller).select("email firstName");
                if (seller === null || seller === void 0 ? void 0 : seller.email) {
                    (0, marketingJourneys_service_js_1.fireMarketingEvent)(marketingJourneys_service_js_1.JOURNEY_EVENTS.PRODUCT_APPROVED, {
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
        yield product.save();
        return res.status(200).json({ message: "Product rejected and returned to draft.", product });
    }
    catch (error) {
        console.error("Error reviewing product:", error);
        return res.status(500).json({ message: "Failed to review product." });
    }
});
exports.reviewProduct = reviewProduct;
const updateProductSocialPosting = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e;
    try {
        const { productId } = req.params;
        const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.userId;
        const isCharity = ((_b = req.user) === null || _b === void 0 ? void 0 : _b.role) === "CHARITY";
        const product = yield Product_model_1.default.findById(productId);
        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }
        const isOwner = isCharity
            ? ((_c = product.charity) === null || _c === void 0 ? void 0 : _c.toString()) === userId
            : ((_d = product.seller) === null || _d === void 0 ? void 0 : _d.toString()) === userId;
        const isAdmin = (0, productReviews_controller_js_1.isAdminUser)((_e = req.user) === null || _e === void 0 ? void 0 : _e.role);
        if (!isOwner && !isAdmin) {
            return res.status(403).json({ message: "Unauthorized to update this product" });
        }
        product.socialPosting = (0, socialPosting_service_js_1.parseSocialPostingInput)(req.body);
        yield product.save();
        return res.status(200).json({
            message: "Social posting preferences updated",
            socialPosting: product.socialPosting,
            product,
        });
    }
    catch (error) {
        console.error("Error updating social posting preferences:", error);
        return res.status(500).json({ message: "Failed to update social posting preferences." });
    }
});
exports.updateProductSocialPosting = updateProductSocialPosting;
const searchSuggest = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { q = "", limit = 8 } = req.query;
        if (!q || String(q).trim().length < 2) {
            return res.status(200).json({ suggestions: [] });
        }
        // escaped: a raw RegExp from user input could throw or be slow
        const regex = new RegExp(String(q).trim().slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        const products = yield Product_model_1.default.find({
            $and: [
                { status: "LIVE", isArchived: false, $or: [{ name: regex }, { brand: regex }, { category: regex }] },
                (0, productMarket_js_1.marketFilter)((0, productMarket_js_1.requestMarket)(req)) || {},
            ],
        })
            .select("name brand category price currency market images slug")
            .limit(Math.min(20, Number(limit) || 8));
        res.status(200).json({ suggestions: products });
    }
    catch (error) {
        res.status(500).json({ message: "Search suggest failed." });
    }
});
exports.searchSuggest = searchSuggest;
const setProductPromoted = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { productId } = req.params;
        const { isPromoted } = req.body;
        if (typeof isPromoted !== "boolean") {
            return res.status(400).json({ message: "isPromoted boolean required." });
        }
        const product = yield Product_model_1.default.findByIdAndUpdate(productId, { isPromoted }, { new: true });
        if (!product)
            return res.status(404).json({ message: "Product not found." });
        res.status(200).json({ message: "Promoted status updated.", product });
    }
    catch (error) {
        res.status(500).json({ message: "Failed to update promoted status." });
    }
});
exports.setProductPromoted = setProductPromoted;
const getEbayAffiliateFeed = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { fetchEbayCuratedFeed } = yield Promise.resolve().then(() => __importStar(require("../../services/ebayAffiliate.service.js")));
        const { limit, offset } = req.query;
        const items = yield fetchEbayCuratedFeed({
            limit: parseInt(limit, 10) || 50,
            offset: parseInt(offset, 10) || 0,
        });
        return res.status(200).json({ items });
    }
    catch (error) {
        console.error("eBay affiliate feed error:", error);
        return res.status(500).json({ message: error.message || "Failed to fetch eBay affiliate feed." });
    }
});
exports.getEbayAffiliateFeed = getEbayAffiliateFeed;
const bulkCreateProducts = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { products: items, status: requestedBulkStatus = "PENDING_REVIEW" } = req.body;
    const { userId, role } = req.user;
    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ message: "A products array is required." });
    }
    if (items.length > 50) {
        return res.status(400).json({ message: "Maximum 50 products per bulk upload." });
    }
    const { CHARITY_SHARE_RATE } = yield Promise.resolve().then(() => __importStar(require("../../constants/platformPolicy.js")));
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
            const charityProfit = item.charityProfit != null
                ? parseFloat(item.charityProfit)
                : numericPrice * CHARITY_SHARE_RATE;
            const product = new Product_model_1.default({
                name,
                slug: yield (0, productSlug_js_1.buildUniqueProductSlug)(name),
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
            const saved = yield product.save();
            const model = role === "USER" ? User_model_1.default : Charity_model_1.default;
            yield model.findByIdAndUpdate(userId, {
                $push: { listedProducts: saved._id },
            });
            created.push(saved);
        }
        catch (err) {
            failed.push({ row: i + 1, name: item === null || item === void 0 ? void 0 : item.name, error: err.message });
        }
    }
    return res.status(201).json({
        message: `${created.length} product(s) submitted. ${failed.length} failed.`,
        createdCount: created.length,
        failedCount: failed.length,
        created,
        failed,
    });
});
exports.bulkCreateProducts = bulkCreateProducts;
/**
 * Affiliate hand-off. Counts the click and returns (POST) or redirects to (GET)
 * the partner URL. GET /products/:productId/go is safe to put in shares and
 * the iOS app; POST /products/:productId/affiliate-click suits beacons.
 */
const findAffiliateTarget = (productId) => __awaiter(void 0, void 0, void 0, function* () {
    if (!mongoose_1.default.Types.ObjectId.isValid(productId))
        return null;
    const product = yield Product_model_1.default.findById(productId).select("affiliateUrl ebayAffiliateUrl ebayItemId checkoutMode status isArchived").lean();
    if (!(0, affiliateUrl_js_1.isAffiliateProduct)(product))
        return null;
    Product_model_1.default.updateOne({ _id: productId }, { $inc: { affiliateClicks: 1 } }).catch(() => { });
    return (0, affiliateUrl_js_1.affiliateOutUrl)(product);
});
const trackAffiliateClick = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const url = yield findAffiliateTarget(req.params.productId);
        if (!url)
            return res.status(404).json({ message: "Not an affiliate product." });
        return res.json({ url });
    }
    catch (_a) {
        return res.status(500).json({ message: "Could not open the partner site." });
    }
});
exports.trackAffiliateClick = trackAffiliateClick;
const goToAffiliate = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const url = yield findAffiliateTarget(req.params.productId);
        if (!url)
            return res.redirect(302, `${process.env.FRONTEND_BASE_URL || "https://www.angelpage.shop"}/product`);
        res.set("Cache-Control", "no-store");
        res.set("X-Robots-Tag", "noindex, nofollow");
        return res.redirect(302, url);
    }
    catch (_a) {
        return res.status(500).json({ message: "Could not open the partner site." });
    }
});
exports.goToAffiliate = goToAffiliate;
/** POST /products/admin/backfill-markets: give older items a market + currency (batches of 5000). */
const backfillMarkets = (_req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const result = yield (0, productMarket_js_1.backfillProductMarkets)({ limit: 5000 });
        return res.json(Object.assign({ success: true }, result));
    }
    catch (error) {
        return res.status(500).json({ message: "Backfill failed." });
    }
});
exports.backfillMarkets = backfillMarkets;
/**
 * GET /products/feed?market=US|GB|CA&limit=&page=
 * Lean catalogue for shopping feeds (Google Merchant Center), sitemaps and AI
 * agents: live, in-stock items of one market with price, currency, who sells
 * it, deal and the partner link for store items.
 */
const getProductFeed = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const market = (0, productMarket_js_1.requestMarket)(req) || "US";
        const limit = Math.min(5000, Math.max(1, Number(req.query.limit) || 1000));
        const page = Math.max(1, Number(req.query.page) || 1);
        const query = {
            $and: [
                { status: "LIVE", isArchived: false, isDemo: { $ne: true }, price: { $gt: 0 } },
                { $or: [{ stockRemaining: { $gt: 0 } }, { stockRemaining: { $exists: false } }, { checkoutMode: { $in: ["ebay_redirect", "affiliate_redirect"] } }] },
                (0, productMarket_js_1.marketFilter)(market),
            ],
        };
        const [docs, total, adminIds] = yield Promise.all([
            Product_model_1.default.find(query)
                .select("name slug additionalInfo price compareAtPrice previousPrice priceDroppedAt currency market images brand condition category subcategory color size checkoutMode affiliateUrl ebayAffiliateUrl ebayItemId affiliateStoreName seller charity updatedAt")
                .populate("charity", "charityName storefrontId")
                .sort({ _id: 1 })
                .skip((page - 1) * limit)
                .limit(limit),
            Product_model_1.default.countDocuments(query),
            (0, productOrigin_js_1.adminIdSet)(),
        ]);
        const items = docs.map(d => {
            const origin = (0, productOrigin_js_1.productOrigin)(d, { adminIds, sellerId: (0, productOrigin_js_1.rawSellerId)(d) });
            return {
                id: String(d._id),
                slug: d.slug || String(d._id),
                title: d.name,
                description: String(d.additionalInfo || "").slice(0, 4000),
                price: Number(d.price),
                currency: d.currency || productMarket_js_1.MARKET_CURRENCY[d.market] || "USD",
                market: d.market || "US",
                deal: (0, productOrigin_js_1.dealInfo)(d),
                images: (d.images || []).map(i => i.url).filter(Boolean).slice(0, 10),
                brand: d.brand || "",
                condition: d.condition || "",
                category: d.category || "",
                subcategory: d.subcategory || "",
                color: d.color || "",
                size: d.size || "",
                origin,
                outboundUrl: origin.partner ? (0, affiliateUrl_js_1.affiliateOutUrl)(d) : null,
                updatedAt: d.updatedAt,
            };
        });
        res.set("Cache-Control", "public, max-age=900");
        return res.json({ market, total, page, limit, items });
    }
    catch (error) {
        console.error("feed:", error);
        return res.status(500).json({ message: "Failed to build the feed." });
    }
});
exports.getProductFeed = getProductFeed;
