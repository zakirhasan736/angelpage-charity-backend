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
exports.getByPath = getByPath;
exports.mapAffiliateApiResponse = mapAffiliateApiResponse;
exports.fetchAffiliateApi = fetchAffiliateApi;
exports.appendAffiliateTracking = appendAffiliateTracking;
const axios_1 = __importDefault(require("axios"));
const safeOutboundUrl_js_1 = require("../utils/safeOutboundUrl.js");
function getByPath(obj, path) {
    if (!path)
        return obj;
    return String(path)
        .split(".")
        .reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}
function mapAffiliateApiResponse(raw, mapping = {}, itemsPath = "products") {
    const defaults = Object.assign({ title: "title", price: "price", image: "image", description: "description", url: "url", id: "id" }, mapping);
    let items = getByPath(raw, itemsPath);
    if (!Array.isArray(items)) {
        if (Array.isArray(raw))
            items = raw;
        else if (raw === null || raw === void 0 ? void 0 : raw.items)
            items = raw.items;
        else if ((raw === null || raw === void 0 ? void 0 : raw.data) && Array.isArray(raw.data))
            items = raw.data;
        else
            items = [];
    }
    return items
        .map((item) => {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w;
        const title = getByPath(item, defaults.title) || item.name || item.product_title;
        const priceRaw = (_c = (_a = getByPath(item, defaults.price)) !== null && _a !== void 0 ? _a : (_b = item.price) === null || _b === void 0 ? void 0 : _b.value) !== null && _c !== void 0 ? _c : (_e = (_d = item.variants) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.price;
        const price = parseFloat(String(priceRaw).replace(/[^\d.]/g, ""));
        const image = getByPath(item, defaults.image) ||
            ((_f = item.image) === null || _f === void 0 ? void 0 : _f.url) ||
            ((_h = (_g = item.images) === null || _g === void 0 ? void 0 : _g[0]) === null || _h === void 0 ? void 0 : _h.src) ||
            ((_k = (_j = item.thumbnailImages) === null || _j === void 0 ? void 0 : _j[0]) === null || _k === void 0 ? void 0 : _k.imageUrl);
        const url = getByPath(item, defaults.url) ||
            item.itemWebUrl ||
            item.permalink ||
            item.link;
        const id = getByPath(item, defaults.id) ||
            item.itemId ||
            item.legacyItemId ||
            item.sku;
        const description = getByPath(item, defaults.description) ||
            item.body_html ||
            item.short_description ||
            "";
        if (!title || !price || Number.isNaN(price))
            return null;
        // the store's "was" / list price, when the feed has one (shown as a deal)
        const wasRaw = (_u = (_t = (_s = (_r = (_q = (_m = (_l = getByPath(item, defaults.compareAtPrice || "compareAtPrice")) !== null && _l !== void 0 ? _l : item.compare_at_price) !== null && _m !== void 0 ? _m : (_p = (_o = item.variants) === null || _o === void 0 ? void 0 : _o[0]) === null || _p === void 0 ? void 0 : _p.compare_at_price) !== null && _q !== void 0 ? _q : item.regular_price) !== null && _r !== void 0 ? _r : item.original_price) !== null && _s !== void 0 ? _s : item.list_price) !== null && _t !== void 0 ? _t : item.was_price) !== null && _u !== void 0 ? _u : (_w = (_v = item.marketingPrice) === null || _v === void 0 ? void 0 : _v.originalPrice) === null || _w === void 0 ? void 0 : _w.value;
        const was = parseFloat(String(wasRaw !== null && wasRaw !== void 0 ? wasRaw : "").replace(/[^\d.]/g, ""));
        const link = (0, safeOutboundUrl_js_1.cleanPublicUrl)(url);
        if (!link)
            return null; // without a working partner link it can't be bought
        const img = (0, safeOutboundUrl_js_1.cleanPublicUrl)(image);
        return {
            externalId: String(id || title),
            name: String(title).slice(0, 200),
            price,
            compareAtPrice: was > price ? was : undefined,
            images: img ? [img] : [],
            additionalInfo: String(description).replace(/<[^>]+>/g, " ").slice(0, 500),
            affiliateUrl: link,
            category: item.category || item.product_type || "",
        };
    })
        .filter(Boolean);
}
function fetchAffiliateApi(_a) {
    return __awaiter(this, arguments, void 0, function* ({ apiUrl, apiKey, headers = {} }) {
        const url = (0, safeOutboundUrl_js_1.cleanPublicUrl)(apiUrl);
        if (!url) {
            throw new Error("Enter a public http(s) API address.");
        }
        const config = {
            method: "GET",
            url,
            timeout: 25000,
            maxRedirects: 3,
            maxContentLength: 15 * 1024 * 1024,
            // never connect to private/internal addresses, also after a redirect
            lookup: safeOutboundUrl_js_1.publicOnlyLookup,
            headers: Object.assign({ Accept: "application/json" }, headers),
        };
        if (apiKey) {
            config.headers.Authorization = `Bearer ${apiKey}`;
            config.headers["X-API-Key"] = apiKey;
        }
        const res = yield (0, axios_1.default)(config);
        return res.data;
    });
}
function appendAffiliateTracking(url, affiliateId) {
    if (!url || !affiliateId)
        return url;
    try {
        const u = new URL(url);
        u.searchParams.set("affiliate_id", affiliateId);
        u.searchParams.set("utm_source", "angelpage");
        u.searchParams.set("utm_medium", "affiliate");
        return u.toString();
    }
    catch (_a) {
        return url;
    }
}
