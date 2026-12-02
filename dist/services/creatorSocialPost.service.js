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
exports.PRODUCT_TARGETS = exports.REEL_TARGETS = void 0;
exports.parseCrossPost = parseCrossPost;
exports.runCreatorSocialPostJob = runCreatorSocialPostJob;
exports.queueCreatorSocialPost = queueCreatorSocialPost;
/**
 * Cross-posts a creator's content to their OWN connected accounts:
 *   - a published, uploaded reel → TikTok, Instagram Reels, YouTube Shorts, Facebook Reels
 *   - a live product            → Facebook, Instagram, TikTok, LinkedIn, X
 * Runs as the "creator-social-post" job. Each platform is logged in SocialPostLog.
 */
const GalleryItem_model_js_1 = __importDefault(require("../models/GalleryItem.model.js"));
const Product_model_1 = __importDefault(require("../models/Product.model"));
const SocialConnection_model_js_1 = __importDefault(require("../models/SocialConnection.model.js"));
const SocialPostLog_model_js_1 = __importDefault(require("../models/SocialPostLog.model.js"));
const socialVideoProviders_service_js_1 = require("./socialVideoProviders.service.js");
const socialPublish_service_js_1 = require("./socialPublish.service.js");
const socialConnect_controller_js_1 = require("../api/socialConnect/socialConnect.controller.js");
const site = () => (process.env.FRONTEND_BASE_URL || "https://www.angelpage.com").replace(/\/$/, "");
exports.REEL_TARGETS = ["tiktok", "instagram", "youtube", "facebook"];
exports.PRODUCT_TARGETS = ["facebook", "instagram", "tiktok", "linkedin", "twitter"];
/** Normalise the per-item "post to my accounts" choices. Missing keys default to on. */
function parseCrossPost(raw, targets) {
    let o = raw;
    if (typeof raw === "string") {
        try {
            o = JSON.parse(raw);
        }
        catch (_a) {
            o = {};
        }
    }
    o = o && typeof o === "object" ? o : {};
    return Object.fromEntries(targets.map((t) => [t, o[t] !== false && o[t] !== "false"]));
}
function run(_a) {
    return __awaiter(this, arguments, void 0, function* ({ owners, targets, cap, wanted, publish, log }) {
        var _b;
        const conns = yield SocialConnection_model_js_1.default.find({ $or: owners }).lean();
        const results = [];
        for (const provider of targets) {
            if (!wanted[provider] || !((_b = socialVideoProviders_service_js_1.CAPABILITIES[provider]) === null || _b === void 0 ? void 0 : _b[cap]))
                continue;
            const conn = conns.find((c) => c.provider === provider);
            if (!conn)
                continue; // not linked: nothing to do
            // retries must never double-post
            const { trigger: _t } = log, same = __rest(log, ["trigger"]);
            if (yield SocialPostLog_model_js_1.default.exists(Object.assign(Object.assign({}, same), { platform: provider, target: "creator", status: "success" })))
                continue;
            const entry = yield SocialPostLog_model_js_1.default.create(Object.assign(Object.assign({}, log), { ownerId: conn.ownerId, platform: provider, status: "pending", target: "creator", attempts: 1 }));
            try {
                const token = yield (0, socialConnect_controller_js_1.accessTokenFor)({ ownerId: conn.ownerId, ownerRole: conn.ownerRole }, provider);
                const r = yield publish(conn, token);
                entry.status = r.skipped ? "skipped" : "success";
                entry.response = r;
                entry.error = r.reason || "";
            }
            catch (e) {
                entry.status = "failed";
                entry.error = String(e.message || e).slice(0, 500);
            }
            yield entry.save();
            results.push(entry);
        }
        return results;
    });
}
function runCreatorSocialPostJob(_a) {
    return __awaiter(this, arguments, void 0, function* ({ kind, id, trigger = "auto" }) {
        var _b, _c;
        if (kind === "reel") {
            const item = yield GalleryItem_model_js_1.default.findById(id);
            if (!item || item.status !== "published")
                return { skipped: true, reason: "Not published" };
            const isUpload = (((_b = item.media) === null || _b === void 0 ? void 0 : _b.source) || "upload") === "upload";
            const isVideo = ["reel", "video"].includes((_c = item.media) === null || _c === void 0 ? void 0 : _c.mediaType);
            if (!isUpload || !isVideo)
                return { skipped: true, reason: "Only uploaded videos can be cross-posted" };
            const link = item.productId ? `${site()}/product/${item.productId}` : `${site()}/reels?item=${item.slug}`;
            return run({
                owners: [{ ownerId: item.authorId, ownerRole: item.authorRole }],
                targets: exports.REEL_TARGETS,
                cap: "postReels",
                wanted: parseCrossPost(item.crossPost, exports.REEL_TARGETS),
                log: { galleryItemId: item._id, contentType: "gallery_item", trigger },
                publish: (conn, token) => (0, socialPublish_service_js_1.publishReel)(conn, token, { videoUrl: item.media.url, thumbnailUrl: item.media.thumbnailUrl, title: item.title, caption: item.caption, link, tags: item.tags }),
            });
        }
        if (kind === "product") {
            const p = yield Product_model_1.default.findById(id);
            if (!p || p.status !== "LIVE" || p.isArchived)
                return { skipped: true, reason: "Not live" };
            if (p.checkoutMode === "affiliate_redirect" || p.checkoutMode === "ebay_redirect")
                return { skipped: true, reason: "Affiliate listing" };
            // products store the creating account in `seller` (users and charities alike)
            const owners = [p.seller, p.charity].filter(Boolean).map((ownerId) => ({ ownerId, ownerRole: { $in: ["USER", "CHARITY"] } }));
            if (!owners.length)
                return { skipped: true, reason: "No owner" };
            const link = `${site()}/product/${p.slug || p._id}`;
            return run({
                owners,
                targets: exports.PRODUCT_TARGETS,
                cap: "postProducts",
                wanted: parseCrossPost(p.crossPost, exports.PRODUCT_TARGETS),
                log: { productId: p._id, contentType: "product", trigger },
                publish: (conn, token) => (0, socialPublish_service_js_1.publishProduct)(conn, token, { title: p.name, price: p.price, link, description: p.description, imageUrls: (p.images || []).map((i) => i.url).filter(Boolean) }),
            });
        }
        throw new Error(`Unknown kind ${kind}`);
    });
}
function queueCreatorSocialPost(kind_1, id_1) {
    return __awaiter(this, arguments, void 0, function* (kind, id, trigger = "auto") {
        const { enqueueJob } = yield Promise.resolve().then(() => __importStar(require("./jobQueue.service.js")));
        yield enqueueJob("creator-social-post", { kind, id: String(id), trigger });
    });
}
