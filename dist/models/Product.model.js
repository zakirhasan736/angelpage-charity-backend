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
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importStar(require("mongoose"));
const productImageSchema = new mongoose_1.Schema({
    url: { type: String, required: true },
    altText: { type: String, default: "" },
});
const productSchema = new mongoose_1.Schema({
    name: { type: String, required: false },
    slug: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    selectedCharityName: { type: String, required: false },
    selectedCharityId: { type: String, required: false },
    additionalInfo: { type: String, required: false },
    price: { type: Number, required: false },
    market: { type: String, enum: ["US", "GB", "CA"], index: true },
    // sample items only: how a demo direct-sale item is labelled (charity shop / seller)
    demoOrigin: {
        type: { type: String, enum: ["charity", "seller"] },
        label: { type: String },
    },
    currency: { type: String, enum: ["USD", "GBP", "CAD"] },
    compareAtPrice: { type: Number, min: 0 },
    previousPrice: { type: Number, min: 0 },
    priceDroppedAt: { type: Date, index: true },
    charityProfit: { type: Number, required: false },
    sellerSharePercent: { type: Number, default: 0, min: 0, max: 100 },
    sellerProfit: { type: Number, required: false },
    fulfillmentType: {
        type: String,
        enum: ["uk_shipping", "personal_delivery", "self_collect", "local_only"],
        default: "uk_shipping",
    },
    sellAreas: { type: [String], default: [] },
    category: { type: String, required: false },
    subcategory: { type: String, required: false },
    condition: { type: String, required: false },
    brand: { type: String, required: false },
    material: { type: String, required: false },
    color: { type: String, required: false },
    weight: { type: String, required: false },
    size: { type: String, required: false },
    dimensions: {
        type: {
            height: { type: String, default: "" },
            width: { type: String, default: "" },
            depth: { type: String, default: "" },
        },
        default: {},
    },
    images: {
        type: [productImageSchema],
        validate: [arrayLimit, "Maximum of 10 images are allowed."],
    },
    videos: {
        type: [productImageSchema],
        default: [],
    },
    quantity: { type: Number, default: 1, min: 1 },
    stockRemaining: { type: Number, default: 1, min: 0 },
    seller: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: false },
    charity: { type: mongoose_1.Schema.Types.ObjectId, ref: "Charity", required: false },
    status: {
        type: String,
        enum: ["DRAFT", "PENDING_REVIEW", "LIVE", "REMOVED"],
        default: "DRAFT",
        required: false,
    },
    isArchived: { type: Boolean, default: false },
    ebayItemId: { type: String },
    ebayOfferId: { type: String },
    ebayAffiliateUrl: { type: String },
    affiliateUrl: { type: String },
    affiliatePartnerId: { type: String },
    // shown on the Buy button for seller "link" listings: "Buy on <store>"
    affiliateStoreName: { type: String, trim: true, maxlength: 60 },
    affiliateClicks: { type: Number, default: 0 },
    shopifyProductId: { type: String },
    wooCommerceProductId: { type: String },
    externalProductUrl: { type: String },
    externalProductId: { type: String },
    source: {
        type: String,
        enum: [
            "angelpage",
            "ebay_sync",
            "ebay_affiliate",
            "shopify_sync",
            "woocommerce_sync",
            "scrape_sync",
        ],
        default: "angelpage",
    },
    checkoutMode: {
        type: String,
        enum: ["stripe", "ebay_redirect", "affiliate_redirect"],
        default: "stripe",
    },
    isPromoted: { type: Boolean, default: false },
    isDemo: { type: Boolean, default: false, index: true },
    // post this listing to the seller's/charity's own connected accounts when it goes live
    crossPost: {
        facebook: { type: Boolean, default: true },
        instagram: { type: Boolean, default: true },
        tiktok: { type: Boolean, default: true },
        linkedin: { type: Boolean, default: true },
        twitter: { type: Boolean, default: true },
    },
    socialPosting: {
        facebook: { type: Boolean, default: true },
        instagram: { type: Boolean, default: true },
        tiktok: { type: Boolean, default: false },
        tiktokVideoUrl: { type: String, default: "" },
    },
}, { timestamps: true });
// Indexes for the public catalogue (thousands of products): listing pages,
// category pages and sitemap batches all filter on these.
productSchema.index({ status: 1, isArchived: 1, category: 1, _id: 1 });
productSchema.index({ status: 1, isArchived: 1, createdAt: -1 });
productSchema.index({ charity: 1, status: 1, isArchived: 1 });
// Price drops: remember the price a document was loaded with, stamp a cut on
// save, then tell shoppers watching the item (price alerts, favourites).
productSchema.post("init", function (doc) {
    doc.$locals.loadedPrice = doc.price;
    doc.$locals.loadedStock = doc.stockRemaining;
});
// New items (and older ones on their next save) get a market from the store
// link, the feed currency, or the seller's / charity's country.
productSchema.pre("save", function () {
    return __awaiter(this, void 0, void 0, function* () {
        const self = this;
        if (self.market && self.currency)
            return;
        const { resolveProductMarket, MARKET_CURRENCY } = yield Promise.resolve().then(() => __importStar(require("../utils/productMarket.js")));
        if (!self.market)
            self.market = yield resolveProductMarket(self);
        self.currency = MARKET_CURRENCY[self.market];
    });
});
productSchema.pre("save", function (next) {
    var _a, _b;
    const self = this;
    const before = Number((_a = self.$locals) === null || _a === void 0 ? void 0 : _a.loadedPrice);
    if (!self.isNew && self.isModified("price") && before > 0 && Number(self.price) > 0 && Number(self.price) < before) {
        self.previousPrice = before;
        self.priceDroppedAt = new Date();
        self.$locals.priceDrop = { from: before, to: Number(self.price) };
    }
    const stockBefore = Number((_b = self.$locals) === null || _b === void 0 ? void 0 : _b.loadedStock);
    if (!self.isNew && self.isModified("stockRemaining") && stockBefore <= 0 && Number(self.stockRemaining) > 0) {
        self.$locals.backInStock = true;
    }
    next();
});
productSchema.post("save", function (doc) {
    var _a, _b;
    const drop = (_a = doc.$locals) === null || _a === void 0 ? void 0 : _a.priceDrop;
    const restock = (_b = doc.$locals) === null || _b === void 0 ? void 0 : _b.backInStock;
    doc.$locals.loadedPrice = doc.price;
    doc.$locals.loadedStock = doc.stockRemaining;
    if (!drop && !restock)
        return;
    doc.$locals.priceDrop = null;
    doc.$locals.backInStock = false;
    if (doc.status !== "LIVE" || doc.isArchived || doc.isDemo)
        return;
    // lazy import: the alerts service imports this model
    Promise.resolve().then(() => __importStar(require("../services/priceAlerts.service.js"))).then(m => {
        if (drop)
            return m.notifyPriceDrop(doc, drop.from);
        return m.notifyBackInStock(doc);
    })
        .catch(err => console.error("[price-alerts]", (err === null || err === void 0 ? void 0 : err.message) || err));
});
// Helper function to validate the number of images
function arrayLimit(val) {
    return val.length <= 10;
}
exports.default = mongoose_1.default.model("Product", productSchema);
