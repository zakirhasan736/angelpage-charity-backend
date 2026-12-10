"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.dealQuery = exports.DEAL_WINDOW_DAYS = exports.rawSellerId = exports.PARTNER_ORIGINS = exports.ORIGINS = void 0;
exports.adminIdSet = adminIdSet;
exports.productOrigin = productOrigin;
exports.originQuery = originQuery;
exports.dealInfo = dealInfo;
/**
 * Where a product comes from, so shoppers always know who sells it:
 *
 *   amazon     partner link to Amazon (affiliate)
 *   ebay       partner link to eBay (affiliate or eBay redirect)
 *   store      partner link to any other online store (seller "link" listings, feeds)
 *   charity    sold on Angelpage by a charity's own storefront
 *   seller     sold on Angelpage by an individual seller (supports a charity)
 *   angelpage  sold on Angelpage by the Angelpage team (admin listings)
 *
 * The first three leave Angelpage to buy; the last three use our checkout.
 * `originQuery` turns the same rules into a Mongo filter for listing pages.
 */
const Admin_model_1 = __importDefault(require("../models/Admin.model"));
const affiliateUrl_js_1 = require("./affiliateUrl.js");
exports.ORIGINS = ["amazon", "ebay", "store", "charity", "seller", "angelpage"];
exports.PARTNER_ORIGINS = ["amazon", "ebay", "store"];
const AMAZON_RE = /(^|\.)amazon\.|(^|\.)amzn\.(to|com)|a\.co$/i;
const EBAY_RE = /(^|\.)ebay\.|ebay\.us$/i;
// Mongo regex on the stored link (host part only roughly; good enough to filter)
const AMAZON_URL = /^https?:\/\/([a-z0-9-]+\.)*(amazon\.[a-z.]+|amzn\.(to|com)|a\.co)(\/|$|\?)/i;
const EBAY_URL = /^https?:\/\/([a-z0-9-]+\.)*(ebay\.[a-z.]+|ebay\.us)(\/|$|\?)/i;
const hostOf = url => {
    try {
        return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    }
    catch (_a) {
        return "";
    }
};
const idOf = v => {
    if (!v)
        return "";
    if (typeof v === "object" && v._id)
        return String(v._id);
    return String(v);
};
let adminCache = { ids: new Set(), at: 0 };
/** Admin account ids (cached 10 min): their direct listings are "Angelpage". */
function adminIdSet() {
    return __awaiter(this, void 0, void 0, function* () {
        if (Date.now() - adminCache.at < 10 * 60 * 1000)
            return adminCache.ids;
        try {
            const ids = yield Admin_model_1.default.find({}).distinct("_id");
            adminCache = { ids: new Set(ids.map(String)), at: Date.now() };
        }
        catch (_a) {
            adminCache = { ids: adminCache.ids, at: Date.now() };
        }
        return adminCache.ids;
    });
}
const isRedirect = p => (p === null || p === void 0 ? void 0 : p.checkoutMode) === "ebay_redirect" || (p === null || p === void 0 ? void 0 : p.checkoutMode) === "affiliate_redirect";
/**
 * @param product  a product doc or plain object (seller/charity may be populated)
 * @param ctx      { adminIds?: Set<string>, sellerId?: string } raw seller id when populate dropped it
 * @returns {{ type: string, label: string, partner: boolean, host?: string, charityName?: string, storefrontId?: string }}
 */
function productOrigin(product, ctx = {}) {
    var _a, _b;
    if (!product)
        return { type: "angelpage", label: "Angelpage", partner: false };
    if (isRedirect(product)) {
        const url = (0, affiliateUrl_js_1.affiliateOutUrl)(product) || "";
        const host = hostOf(url);
        if (product.checkoutMode === "ebay_redirect" || EBAY_RE.test(host)) {
            return { type: "ebay", label: "eBay", partner: true, host };
        }
        if (AMAZON_RE.test(host))
            return { type: "amazon", label: "Amazon", partner: true, host };
        const label = product.affiliateStoreName || host || "Partner store";
        return { type: "store", label, partner: true, host };
    }
    // sample direct-sale items say what kind of seller they stand for, without naming anyone real
    if (product.isDemo && ((_a = product.demoOrigin) === null || _a === void 0 ? void 0 : _a.type)) {
        return { type: product.demoOrigin.type, label: product.demoOrigin.label || "Sample", partner: false };
    }
    const sellerId = ctx.sellerId || idOf(product.seller);
    const charityId = idOf(product.charity);
    const charity = product.charity && typeof product.charity === "object" ? product.charity : null;
    if (charityId && (!sellerId || sellerId === charityId)) {
        return {
            type: "charity",
            label: (charity === null || charity === void 0 ? void 0 : charity.charityName) || "Charity shop",
            partner: false,
            charityName: charity === null || charity === void 0 ? void 0 : charity.charityName,
            storefrontId: (charity === null || charity === void 0 ? void 0 : charity.storefrontId) ? String(charity.storefrontId) : undefined,
        };
    }
    if (sellerId && ((_b = ctx.adminIds) === null || _b === void 0 ? void 0 : _b.has(sellerId))) {
        return { type: "angelpage", label: "Angelpage", partner: false };
    }
    if (sellerId) {
        const s = product.seller && typeof product.seller === "object" ? product.seller : null;
        const name = [s === null || s === void 0 ? void 0 : s.firstName, s === null || s === void 0 ? void 0 : s.lastName].filter(Boolean).join(" ");
        return { type: "seller", label: name || "Independent seller", partner: false, charityName: charity === null || charity === void 0 ? void 0 : charity.charityName };
    }
    return { type: "angelpage", label: "Angelpage", partner: false };
}
/** Raw seller id even after populate() replaced it with null (charity/admin ids). */
const rawSellerId = doc => {
    try {
        const populated = typeof (doc === null || doc === void 0 ? void 0 : doc.populated) === "function" ? doc.populated("seller") : null;
        return idOf(populated || (doc === null || doc === void 0 ? void 0 : doc.seller));
    }
    catch (_a) {
        return idOf(doc === null || doc === void 0 ? void 0 : doc.seller);
    }
};
exports.rawSellerId = rawSellerId;
const DIRECT = { checkoutMode: { $nin: ["ebay_redirect", "affiliate_redirect"] } };
/** Mongo filter for one origin (or a comma list). Returns null when nothing valid was asked for. */
function originQuery(raw) {
    return __awaiter(this, void 0, void 0, function* () {
        const wanted = String(raw || "")
            .split(",")
            .map(s => s.trim().toLowerCase())
            .filter(s => exports.ORIGINS.includes(s));
        if (!wanted.length)
            return null;
        const adminIds = [...(yield adminIdSet())];
        const toObjectIds = adminIds; // strings work in $in against ObjectId via casting
        const clauses = wanted.map(type => {
            switch (type) {
                case "amazon":
                    return { checkoutMode: "affiliate_redirect", affiliateUrl: AMAZON_URL };
                case "ebay":
                    return {
                        $or: [
                            { checkoutMode: "ebay_redirect" },
                            { checkoutMode: "affiliate_redirect", affiliateUrl: EBAY_URL },
                        ],
                    };
                case "store":
                    return {
                        checkoutMode: "affiliate_redirect",
                        affiliateUrl: { $not: AMAZON_URL, $exists: true },
                        $nor: [{ affiliateUrl: EBAY_URL }],
                    };
                case "charity":
                    return Object.assign(Object.assign({}, DIRECT), { charity: { $exists: true, $ne: null }, $expr: { $eq: ["$seller", "$charity"] } });
                case "angelpage":
                    return Object.assign(Object.assign({}, DIRECT), { seller: { $in: toObjectIds } });
                case "seller":
                default:
                    return Object.assign(Object.assign({}, DIRECT), { seller: { $exists: true, $ne: null, $nin: toObjectIds }, $expr: { $ne: ["$seller", "$charity"] } });
            }
        });
        // samples: direct-sale demo items carry their kind in demoOrigin
        const withDemo = wanted.map((type, k) => {
            if (type === "charity" || type === "seller") {
                return { $or: [clauses[k], Object.assign(Object.assign({}, DIRECT), { isDemo: true, "demoOrigin.type": type })] };
            }
            if (type === "angelpage") {
                return { $or: [clauses[k], Object.assign(Object.assign({}, DIRECT), { isDemo: true, seller: { $exists: false }, "demoOrigin.type": { $exists: false } })] };
            }
            return clauses[k];
        });
        return withDemo.length === 1 ? withDemo[0] : { $or: withDemo };
    });
}
/** Recently cut prices or a higher "was" price: what the deals pages show. */
exports.DEAL_WINDOW_DAYS = 30;
const dealQuery = () => ({
    $or: [
        { $expr: { $gt: [{ $ifNull: ["$compareAtPrice", 0] }, "$price"] } },
        { priceDroppedAt: { $gte: new Date(Date.now() - exports.DEAL_WINDOW_DAYS * 864e5) } },
    ],
});
exports.dealQuery = dealQuery;
/** Percent off for a product, from its "was" price or last price before a cut. */
function dealInfo(p) {
    const price = Number(p === null || p === void 0 ? void 0 : p.price) || 0;
    const recentDrop = (p === null || p === void 0 ? void 0 : p.priceDroppedAt) && Date.now() - new Date(p.priceDroppedAt).getTime() < exports.DEAL_WINDOW_DAYS * 864e5;
    const was = Math.max(Number(p === null || p === void 0 ? void 0 : p.compareAtPrice) || 0, recentDrop ? Number(p === null || p === void 0 ? void 0 : p.previousPrice) || 0 : 0);
    if (!price || was <= price)
        return null;
    return { wasPrice: was, percentOff: Math.round(((was - price) / was) * 100) };
}
