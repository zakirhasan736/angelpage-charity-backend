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
exports.requestMarket = exports.MARKET_CURRENCY = exports.MARKETS = void 0;
exports.normalizeMarket = normalizeMarket;
exports.marketFromUrl = marketFromUrl;
exports.resolveProductMarket = resolveProductMarket;
exports.marketFilter = marketFilter;
exports.backfillProductMarkets = backfillProductMarkets;
/**
 * Regional catalogues. Each product belongs to one market and is priced in
 * that market's currency:
 *
 *   US  United States   USD   (default, and for every other country)
 *   GB  United Kingdom  GBP
 *   CA  Canada          CAD
 *
 * Shoppers see the products of the market they picked (cookie on the site,
 * `?market=` on API calls). Checkout already charges in the shipping
 * country's currency, so a UK shopper buying a UK item pays the listed £.
 */
const mongoose_1 = __importDefault(require("mongoose"));
const ukValidation_js_1 = require("./ukValidation.js");
exports.MARKETS = ["US", "GB", "CA"];
exports.MARKET_CURRENCY = { US: "USD", GB: "GBP", CA: "CAD" };
const CURRENCY_MARKET = { USD: "US", GBP: "GB", CAD: "CA" };
/** "US" | "GB" | "CA" from anything people send (UK, gb, United Kingdom, CA, canada…), else null. */
function normalizeMarket(raw) {
    const v = String(raw || "").trim().toUpperCase();
    if (!v)
        return null;
    if (v === "UK" || v === "GB")
        return "GB";
    if (v === "US" || v === "USA")
        return "US";
    if (v === "CA")
        return "CA";
    const c = (0, ukValidation_js_1.currencyForCountry)(raw);
    if (c === "gbp")
        return "GB";
    if (c === "cad")
        return "CA";
    if (/united states|america/i.test(String(raw)))
        return "US";
    return null;
}
/** The market a store link points at: amazon.co.uk → GB, ebay.ca → CA, amazon.com → US. */
function marketFromUrl(url) {
    let host = "";
    try {
        host = new URL(url).hostname.toLowerCase();
    }
    catch (_a) {
        return null;
    }
    if (/\.(co\.)?uk$/.test(host))
        return "GB";
    if (/\.ca$/.test(host))
        return "CA";
    if (/(^|\.)(amazon|ebay)\.com$/.test(host) || /\.us$/.test(host))
        return "US";
    return null;
}
const countryOf = (Model, id) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    if (!id)
        return null;
    try {
        const doc = yield Model.findById(id).select("country addresses").lean();
        return (doc === null || doc === void 0 ? void 0 : doc.country) || ((_b = (_a = doc === null || doc === void 0 ? void 0 : doc.addresses) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.country) || null;
    }
    catch (_c) {
        return null;
    }
});
/** Work out a product's market: feed currency, store link, then the seller's or charity's country. */
function resolveProductMarket(p) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        // a feed's own currency wins: the price is in it
        if (p.currency && CURRENCY_MARKET[String(p.currency).toUpperCase()])
            return CURRENCY_MARKET[String(p.currency).toUpperCase()];
        const fromUrl = marketFromUrl(p.affiliateUrl || p.ebayAffiliateUrl || p.externalProductUrl || "");
        if (fromUrl)
            return fromUrl;
        const models = mongoose_1.default.models;
        const sellerId = ((_a = p.seller) === null || _a === void 0 ? void 0 : _a._id) || p.seller;
        const charityId = ((_b = p.charity) === null || _b === void 0 ? void 0 : _b._id) || p.charity;
        const country = (models.User && (yield countryOf(models.User, sellerId))) ||
            (models.Charity && (yield countryOf(models.Charity, sellerId))) ||
            (models.Charity && (yield countryOf(models.Charity, charityId)));
        return normalizeMarket(country) || "US";
    });
}
/** Mongo filter for a market; items saved before markets existed count as US. */
function marketFilter(market) {
    const m = normalizeMarket(market);
    if (!m)
        return null;
    if (m === "US")
        return { $or: [{ market: "US" }, { market: { $exists: false } }, { market: null }] };
    return { market: m };
}
/** Market a request asked for (?market= or X-Market header); null = no filter. */
const requestMarket = req => { var _a, _b; return normalizeMarket(((_a = req === null || req === void 0 ? void 0 : req.query) === null || _a === void 0 ? void 0 : _a.market) || ((_b = req === null || req === void 0 ? void 0 : req.get) === null || _b === void 0 ? void 0 : _b.call(req, "x-market"))); };
exports.requestMarket = requestMarket;
/**
 * Give older products a market + currency. Runs in batches at start-up and from
 * the admin endpoint; uses updateOne so save hooks (price alerts) don't fire.
 */
function backfillProductMarkets() {
    return __awaiter(this, arguments, void 0, function* ({ limit = 5000 } = {}) {
        const Product = mongoose_1.default.models.Product;
        if (!Product)
            return { updated: 0 };
        const docs = yield Product.find({ $or: [{ market: { $exists: false } }, { market: null }] })
            .select("affiliateUrl ebayAffiliateUrl externalProductUrl currency seller charity")
            .limit(limit)
            .lean();
        let updated = 0;
        for (const d of docs) {
            const market = yield resolveProductMarket(d);
            yield Product.updateOne({ _id: d._id }, { $set: { market, currency: exports.MARKET_CURRENCY[market] } });
            updated += 1;
        }
        return { updated, remaining: docs.length === limit };
    });
}
