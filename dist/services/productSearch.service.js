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
exports.textClauses = textClauses;
exports.searchProducts = searchProducts;
exports.shapeProduct = shapeProduct;
/**
 * One product search used by the listing page, deals/campaign pages and the
 * shopping assistant, so all three agree on filters and on how a product is
 * described (who sells it, any deal).
 */
const Product_model_1 = __importDefault(require("../models/Product.model"));
const productMarket_js_1 = require("../utils/productMarket.js");
const productOrigin_js_1 = require("../utils/productOrigin.js");
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function textClauses(terms = []) {
    const unique = [...new Set(terms.filter(Boolean).map(t => String(t).trim()).filter(t => t.length > 1))].slice(0, 12);
    if (!unique.length)
        return null;
    const or = [];
    for (const t of unique) {
        const re = { $regex: esc(t), $options: "i" };
        or.push({ name: re }, { brand: re }, { category: re }, { subcategory: re }, { additionalInfo: re });
    }
    return { $or: or };
}
const SORTS = {
    newest: { isDemo: 1, createdAt: -1 },
    price_asc: { isDemo: 1, price: 1 },
    price_desc: { isDemo: 1, price: -1 },
    deals: { isDemo: 1, priceDroppedAt: -1, createdAt: -1 },
};
/**
 * @param {object} o
 *   q / terms, category, subcategory, origin (comma list), deals (bool),
 *   minPrice, maxPrice, condition, excludeIds, sort, limit, page, promoted, status, isArchived,
 *   market (US/GB/CA: that regional catalogue only)
 */
function searchProducts() {
    return __awaiter(this, arguments, void 0, function* (o = {}) {
        var _a;
        const and = [
            { status: o.status || "LIVE" },
            { isArchived: o.isArchived === undefined ? false : o.isArchived },
        ];
        if (o.promoted)
            and.push({ isPromoted: true });
        const mf = (0, productMarket_js_1.marketFilter)(o.market);
        if (mf)
            and.push(mf);
        if (o.category)
            and.push({ category: { $regex: `^${esc(o.category)}$`, $options: "i" } });
        if (o.subcategory)
            and.push({ subcategory: { $regex: `^${esc(o.subcategory)}$`, $options: "i" } });
        if (o.condition)
            and.push({ condition: { $regex: esc(o.condition), $options: "i" } });
        const min = Number(o.minPrice);
        const max = Number(o.maxPrice);
        if (min > 0 || max > 0)
            and.push({ price: Object.assign(Object.assign({}, (min > 0 ? { $gte: min } : {})), (max > 0 ? { $lte: max } : {})) });
        const terms = o.terms || (o.q ? [o.q, ...String(o.q).split(/\s+/).filter(w => w.length > 3)] : []);
        const text = textClauses(terms);
        if (text)
            and.push(text);
        if (o.origin) {
            const oq = yield (0, productOrigin_js_1.originQuery)(o.origin);
            if (oq)
                and.push(oq);
        }
        if (o.deals)
            and.push((0, productOrigin_js_1.dealQuery)());
        if ((_a = o.excludeIds) === null || _a === void 0 ? void 0 : _a.length)
            and.push({ _id: { $nin: o.excludeIds } });
        const limit = Math.min(200, Math.max(1, Number(o.limit) || 48));
        const page = Math.max(1, Number(o.page) || 1);
        const sort = SORTS[o.sort] || SORTS.newest;
        const query = { $and: and };
        const [docs, total, adminIds] = yield Promise.all([
            Product_model_1.default.find(query)
                .populate("seller", "firstName lastName profileImage addresses charityName")
                .populate("charity", "charityName charityID storefrontId profileImage addresses")
                .sort(sort)
                .skip((page - 1) * limit)
                .limit(limit),
            o.count === false ? Promise.resolve(undefined) : Product_model_1.default.countDocuments(query),
            (0, productOrigin_js_1.adminIdSet)(),
        ]);
        return { products: docs.map(d => shapeProduct(d, adminIds)), total, page, limit };
    });
}
/** The public listing shape (seller/charity trimmed) plus `origin` and `deal`. */
function shapeProduct(doc, adminIds) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l;
    const p = typeof doc.toObject === "function" ? doc.toObject() : doc;
    const origin = (0, productOrigin_js_1.productOrigin)(doc, { adminIds, sellerId: (0, productOrigin_js_1.rawSellerId)(doc) });
    return Object.assign(Object.assign({}, p), { seller: {
            firstName: (_a = p.seller) === null || _a === void 0 ? void 0 : _a.firstName,
            lastName: (_b = p.seller) === null || _b === void 0 ? void 0 : _b.lastName,
            profileImage: (_c = p.seller) === null || _c === void 0 ? void 0 : _c.profileImage,
            address: (_e = (_d = p.seller) === null || _d === void 0 ? void 0 : _d.addresses) === null || _e === void 0 ? void 0 : _e[0],
        }, charity: {
            charityName: (_f = p.charity) === null || _f === void 0 ? void 0 : _f.charityName,
            charityID: (_g = p.charity) === null || _g === void 0 ? void 0 : _g.charityID,
            storefrontId: (_h = p.charity) === null || _h === void 0 ? void 0 : _h.storefrontId,
            profileImage: (_j = p.charity) === null || _j === void 0 ? void 0 : _j.profileImage,
            address: (_l = (_k = p.charity) === null || _k === void 0 ? void 0 : _k.addresses) === null || _l === void 0 ? void 0 : _l[0],
        }, origin, deal: (0, productOrigin_js_1.dealInfo)(p), market: p.market || "US", currency: p.currency || productMarket_js_1.MARKET_CURRENCY[p.market] || "USD" });
}
