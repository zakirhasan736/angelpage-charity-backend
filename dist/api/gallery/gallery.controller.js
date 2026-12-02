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
exports.runGallerySocialPostJob = exports.importGalleryItems = exports.deleteGalleryItem = exports.shareGalleryItem = exports.publishGalleryItem = exports.createGalleryItem = exports.getAdminGallery = exports.getMyGallery = exports.getGalleryBySlug = exports.getPublishedGallery = exports.authorDisplayName = exports.getAuthorProfile = void 0;
const fs_1 = __importDefault(require("fs"));
const GalleryItem_model_js_1 = __importDefault(require("../../models/GalleryItem.model.js"));
const Product_model_1 = __importDefault(require("../../models/Product.model"));
const User_model_1 = __importDefault(require("../../models/User.model"));
const Charity_model_1 = __importDefault(require("../../models/Charity.model"));
const Admin_model_1 = __importDefault(require("../../models/Admin.model"));
const cloudinary_1 = __importDefault(require("../../config/cloudinary"));
const adminRoles_js_1 = require("../../constants/adminRoles.js");
const charityAccess_js_1 = require("../../utils/charityAccess.js");
const socialPosting_service_js_1 = require("../../services/socialPosting.service.js");
const gallerySocial_service_js_1 = require("../../services/gallerySocial.service.js");
Object.defineProperty(exports, "runGallerySocialPostJob", { enumerable: true, get: function () { return gallerySocial_service_js_1.runGallerySocialPostJob; } });
const jobQueue_service_js_1 = require("../../services/jobQueue.service.js");
const socialVideoProviders_service_js_1 = require("../../services/socialVideoProviders.service.js");
const socialConnect_controller_js_1 = require("../socialConnect/socialConnect.controller.js");
const creatorSocialPost_service_js_1 = require("../../services/creatorSocialPost.service.js");
const mongoose_1 = __importDefault(require("mongoose"));
/** A product the poster is allowed to tag: their own listing (admins: any live listing). */
const assertTaggableProduct = (productId, req, owner) => __awaiter(void 0, void 0, void 0, function* () {
    if (!productId)
        return undefined;
    if (!mongoose_1.default.isValidObjectId(productId)) {
        const e = new Error("That product wasn't found.");
        e.status = 400;
        throw e;
    }
    const p = yield Product_model_1.default.findById(productId).select("seller charity status");
    const mine = p && [p.seller, p.charity].some((x) => x && String(x) === String(owner.ownerId));
    if (!p || (!mine && !(0, adminRoles_js_1.isAdminRole)(req.user.role))) {
        const e = new Error("You can only tag your own listings.");
        e.status = 403;
        throw e;
    }
    return p._id;
});
const slugify = (text) => text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
const getAuthorProfile = (authorId, authorRole) => __awaiter(void 0, void 0, void 0, function* () {
    switch (authorRole) {
        case "USER":
            return User_model_1.default.findById(authorId).select("firstName lastName profileImage");
        case "CHARITY":
            return Charity_model_1.default.findById(authorId).select("charityName profileImage firstName lastName");
        case "ADMIN":
            return Admin_model_1.default.findById(authorId).select("firstName lastName profileImage");
        default:
            return null;
    }
});
exports.getAuthorProfile = getAuthorProfile;
const authorDisplayName = (profile, role) => {
    if (!profile)
        return "Angelpage";
    if (role === "CHARITY")
        return profile.charityName || profile.firstName || "Charity";
    return `${profile.firstName || ""} ${profile.lastName || ""}`.trim() || "Creator";
};
exports.authorDisplayName = authorDisplayName;
const parseKind = (kind, mimeType) => {
    if (kind === "reel" || kind === "document" || kind === "photo")
        return kind;
    if (mimeType === null || mimeType === void 0 ? void 0 : mimeType.startsWith("video/"))
        return "reel";
    if (mimeType === "application/pdf")
        return "document";
    return "photo";
};
const uploadMedia = (file, kindHint) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    const isVideo = ((_a = file.mimetype) === null || _a === void 0 ? void 0 : _a.startsWith("video/")) || kindHint === "reel";
    const folder = isVideo ? "gallery/reels" : "gallery/images";
    const options = isVideo
        ? {
            folder,
            resource_type: "video",
            eager: [{ width: 640, height: 360, crop: "fill", format: "jpg" }],
        }
        : { folder };
    const result = yield cloudinary_1.default.uploader.upload(file.path, options);
    const thumbnailUrl = isVideo && ((_c = (_b = result.eager) === null || _b === void 0 ? void 0 : _b[0]) === null || _c === void 0 ? void 0 : _c.secure_url)
        ? result.eager[0].secure_url
        : result.secure_url;
    return {
        url: result.secure_url,
        publicId: result.public_id,
        mediaType: isVideo ? "reel" : kindHint === "document" ? "document" : "image",
        mimeType: file.mimetype,
        thumbnailUrl,
        durationSec: result.duration || undefined,
    };
});
const cleanupFile = (file) => {
    if (file === null || file === void 0 ? void 0 : file.path) {
        fs_1.default.unlink(file.path, () => { });
    }
};
const parseTags = (raw) => {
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
            /* comma-separated fallback */
        }
        return raw
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean);
    }
    return [];
};
const getPublishedGallery = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { kind, tag, charityId, limit = 24, page = 1 } = req.query;
        const query = { status: "published" };
        if (kind)
            query.kind = kind;
        if (charityId)
            query.charityId = charityId;
        if (tag)
            query.tags = tag;
        const items = yield GalleryItem_model_js_1.default.find(query)
            .sort({ isDemo: 1, publishedAt: -1, createdAt: -1 })
            .limit(Number(limit))
            .skip((Number(page) - 1) * Number(limit))
            .lean();
        const productIds = [
            ...new Set(items.map((item) => String(item.productId || "")).filter(Boolean)),
        ];
        const charityIds = [
            ...new Set(items.map((item) => String(item.charityId || "")).filter(Boolean)),
        ];
        const [products, charities] = yield Promise.all([
            productIds.length
                ? Product_model_1.default.find({ _id: { $in: productIds } }).select("_id slug").lean()
                : [],
            charityIds.length
                ? Charity_model_1.default.find({ _id: { $in: charityIds } })
                    .select("_id charityName profileImage")
                    .lean()
                : [],
        ]);
        const slugById = new Map(products.map((product) => [String(product._id), product.slug]));
        const charityById = new Map(charities.map((charity) => [String(charity._id), charity]));
        const enriched = items.map((item) => {
            const charity = item.charityId
                ? charityById.get(String(item.charityId))
                : null;
            return Object.assign(Object.assign({}, item), { productSlug: item.productId
                    ? slugById.get(String(item.productId)) || null
                    : null, charityName: (charity === null || charity === void 0 ? void 0 : charity.charityName) || null, charityProfileImage: (charity === null || charity === void 0 ? void 0 : charity.profileImage) || null });
        });
        const total = yield GalleryItem_model_js_1.default.countDocuments(query);
        res.json({ items: enriched, total, page: Number(page) });
    }
    catch (error) {
        res.status(500).json({ message: "Failed to fetch gallery." });
    }
});
exports.getPublishedGallery = getPublishedGallery;
const getGalleryBySlug = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const item = yield GalleryItem_model_js_1.default.findOne({
            slug: req.params.slug,
            status: "published",
        });
        if (!item)
            return res.status(404).json({ message: "Not found." });
        item.viewCount += 1;
        yield item.save();
        res.json({ item });
    }
    catch (error) {
        res.status(500).json({ message: "Failed to fetch item." });
    }
});
exports.getGalleryBySlug = getGalleryBySlug;
const getMyGallery = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { userId, role } = req.user;
        const authorId = (0, charityAccess_js_1.isCharityAccountRole)(role)
            ? (0, charityAccess_js_1.resolveCharityId)(req.user)
            : userId;
        const authorRole = (0, charityAccess_js_1.isCharityAccountRole)(role) ? "CHARITY" : role;
        const items = yield GalleryItem_model_js_1.default.find({ authorId, authorRole }).sort({
            updatedAt: -1,
        });
        res.json({ items });
    }
    catch (error) {
        res.status(500).json({ message: "Failed to fetch your gallery." });
    }
});
exports.getMyGallery = getMyGallery;
const getAdminGallery = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { status } = req.query;
        const query = status ? { status } : {};
        const items = yield GalleryItem_model_js_1.default.find(query).sort({ updatedAt: -1 });
        res.json({ items });
    }
    catch (error) {
        res.status(500).json({ message: "Failed to fetch gallery queue." });
    }
});
exports.getAdminGallery = getAdminGallery;
const createGalleryItem = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    try {
        const { userId, role } = req.user;
        const { title, caption, kind, tags, productId, socialPosting, crossPost, publishNow } = req.body;
        if (!(title === null || title === void 0 ? void 0 : title.trim())) {
            return res.status(400).json({ message: "Title is required." });
        }
        if (!((_a = req.file) === null || _a === void 0 ? void 0 : _a.path)) {
            return res.status(400).json({ message: "Media file is required." });
        }
        const authorId = (0, charityAccess_js_1.isCharityAccountRole)(role)
            ? (0, charityAccess_js_1.resolveCharityId)(req.user)
            : userId;
        const authorRole = (0, charityAccess_js_1.isCharityAccountRole)(role) ? "CHARITY" : role;
        const profile = yield (0, exports.getAuthorProfile)(authorId, authorRole);
        const media = yield uploadMedia(req.file, kind);
        cleanupFile(req.file);
        let slug = slugify(title);
        if (yield GalleryItem_model_js_1.default.findOne({ slug })) {
            slug = `${slug}-${Date.now()}`;
        }
        const parsedKind = parseKind(kind, req.file.mimetype);
        let status = "pending_review";
        if ((0, adminRoles_js_1.isAdminRole)(role)) {
            status =
                publishNow === "true" || publishNow === true ? "published" : "pending_review";
        }
        const item = yield GalleryItem_model_js_1.default.create({
            title: title.trim(),
            slug,
            caption: caption || "",
            media,
            kind: parsedKind,
            tags: parseTags(tags),
            productId: yield assertTaggableProduct(productId, req, { ownerId: authorId }),
            charityId: authorRole === "CHARITY" ? authorId : undefined,
            authorId,
            authorRole,
            authorName: (0, exports.authorDisplayName)(profile, authorRole),
            authorAvatar: (profile === null || profile === void 0 ? void 0 : profile.profileImage) || "",
            status,
            publishedAt: status === "published" ? new Date() : undefined,
            socialPosting: Object.assign(Object.assign({}, (0, socialPosting_service_js_1.parseSocialPostingInput)(socialPosting)), { autoPostOnPublish: true, twitter: false }),
            crossPost: (0, creatorSocialPost_service_js_1.parseCrossPost)(crossPost, creatorSocialPost_service_js_1.REEL_TARGETS),
        });
        if (status === "published" && ((_b = item.socialPosting) === null || _b === void 0 ? void 0 : _b.autoPostOnPublish)) {
            yield (0, gallerySocial_service_js_1.queueGallerySocialPost)(item, (0, adminRoles_js_1.isAdminRole)(role) ? "admin" : "auto");
        }
        if (status === "published") {
            (0, creatorSocialPost_service_js_1.queueCreatorSocialPost)("reel", item._id).catch((e) => console.error("creator reel queue:", e.message));
        }
        res.status(201).json({ message: "Gallery item saved.", item });
    }
    catch (error) {
        cleanupFile(req.file);
        console.error("createGalleryItem:", error);
        res.status(error.status || 500).json({ message: error.message || "Failed to create gallery item." });
    }
});
exports.createGalleryItem = createGalleryItem;
const publishGalleryItem = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const item = yield GalleryItem_model_js_1.default.findById(req.params.id);
        if (!item)
            return res.status(404).json({ message: "Not found." });
        item.status = "published";
        item.publishedAt = new Date();
        yield item.save();
        if (((_a = item.socialPosting) === null || _a === void 0 ? void 0 : _a.autoPostOnPublish) !== false) {
            yield (0, gallerySocial_service_js_1.queueGallerySocialPost)(item, "admin");
        }
        (0, creatorSocialPost_service_js_1.queueCreatorSocialPost)("reel", item._id, "admin").catch((e) => console.error("creator reel queue:", e.message));
        res.json({ message: "Published.", item });
    }
    catch (error) {
        res.status(500).json({ message: "Failed to publish." });
    }
});
exports.publishGalleryItem = publishGalleryItem;
const shareGalleryItem = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const item = yield GalleryItem_model_js_1.default.findById(req.params.id);
        if (!item)
            return res.status(404).json({ message: "Not found." });
        const ownerId = (0, charityAccess_js_1.isCharityAccountRole)(req.user.role)
            ? (0, charityAccess_js_1.resolveCharityId)(req.user)
            : req.user.userId;
        const isOwner = item.authorId.toString() === (ownerId === null || ownerId === void 0 ? void 0 : ownerId.toString());
        if (!isOwner && !(0, adminRoles_js_1.isAdminRole)(req.user.role)) {
            return res.status(403).json({ message: "Not authorized." });
        }
        const { platforms } = req.body;
        yield (0, jobQueue_service_js_1.enqueueJob)("gallery-social-post", {
            galleryItemId: item._id.toString(),
            platforms,
            trigger: "manual",
            ownerId: req.user.userId,
        });
        res.json({ success: true, message: "Share queued to social platforms." });
    }
    catch (error) {
        res.status(400).json({ message: error.message });
    }
});
exports.shareGalleryItem = shareGalleryItem;
const deleteGalleryItem = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const item = yield GalleryItem_model_js_1.default.findById(req.params.id);
        if (!item)
            return res.status(404).json({ message: "Not found." });
        const ownerId = (0, charityAccess_js_1.isCharityAccountRole)(req.user.role)
            ? (0, charityAccess_js_1.resolveCharityId)(req.user)
            : req.user.userId;
        const isOwner = item.authorId.toString() === (ownerId === null || ownerId === void 0 ? void 0 : ownerId.toString());
        if (!isOwner && !(0, adminRoles_js_1.isAdminRole)(req.user.role)) {
            return res.status(403).json({ message: "Not authorized." });
        }
        yield item.deleteOne();
        res.json({ message: "Deleted." });
    }
    catch (error) {
        res.status(500).json({ message: "Failed to delete." });
    }
});
exports.deleteGalleryItem = deleteGalleryItem;
/** Copy a platform thumbnail to Cloudinary (TikTok/Instagram thumbnail URLs expire). */
const persistThumbnail = (url) => __awaiter(void 0, void 0, void 0, function* () {
    if (!url)
        return "";
    try {
        const r = yield cloudinary_1.default.uploader.upload(url, { folder: "gallery/thumbnails" });
        return r.secure_url;
    }
    catch (_a) {
        return url;
    }
});
/**
 * POST /gallery/import
 * Body: { url } for a pasted link, or { provider, videoIds: [] } for videos picked
 * from a connected account; plus optional title, caption, tags, publishNow.
 * Videos are embedded with the platform player; nothing is downloaded.
 */
const importGalleryItems = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { role } = req.user;
        const { url, provider, videoIds, title, caption, tags, publishNow, productId, productIds } = req.body || {};
        const owner = (0, socialConnect_controller_js_1.ownerOf)(req.user);
        const authorId = owner.ownerId;
        const authorRole = owner.ownerRole;
        const profile = yield (0, exports.getAuthorProfile)(authorId, authorRole);
        let picked = [];
        if (url) {
            const r = yield (0, socialVideoProviders_service_js_1.resolveLink)(url);
            picked = [Object.assign(Object.assign({}, r), { caption: "" })];
        }
        else if (provider && Array.isArray(videoIds) && videoIds.length) {
            if (!socialVideoProviders_service_js_1.IMPORT_PROVIDERS.includes(provider))
                return res.status(400).json({ message: "Videos can't be imported from this platform." });
            const wanted = new Set(videoIds.map(String).slice(0, 20));
            const token = yield (0, socialConnect_controller_js_1.accessTokenFor)(owner, provider);
            // only videos that really belong to the connected account
            let cursor;
            for (let page = 0; page < 6 && wanted.size > picked.length; page += 1) {
                const r = yield (0, socialVideoProviders_service_js_1.listVideos)(provider, token, { cursor });
                r.items.filter((v) => wanted.has(String(v.id))).forEach((v) => picked.push({ provider, externalId: String(v.id), title: v.title, caption: v.caption, thumbnailUrl: v.thumbnailUrl, permalink: v.permalink, embedUrl: v.embedUrl, durationSec: v.durationSec }));
                if (!r.nextCursor)
                    break;
                cursor = r.nextCursor;
            }
            if (!picked.length)
                return res.status(404).json({ message: "Those videos weren't found on your account." });
        }
        else {
            return res.status(400).json({ message: "Paste a link or pick videos to import." });
        }
        // product tags: one for all, or per video { [videoId]: productId }
        const tagFor = {};
        for (const v of picked) {
            const pid = (productIds && typeof productIds === "object" && productIds[v.externalId]) || productId;
            tagFor[v.externalId] = yield assertTaggableProduct(pid, req, owner);
        }
        const status = (0, adminRoles_js_1.isAdminRole)(role) && (publishNow === true || publishNow === "true") ? "published" : "pending_review";
        const created = [];
        const skipped = [];
        for (const v of picked) {
            const exists = yield GalleryItem_model_js_1.default.findOne({ authorId, "media.source": v.provider, "media.externalId": v.externalId }).select("_id");
            if (exists) {
                skipped.push(v.externalId);
                continue;
            }
            const itemTitle = (picked.length === 1 && (title === null || title === void 0 ? void 0 : title.trim())) || v.title || "Community story";
            let slug = slugify(itemTitle) || "story";
            if (yield GalleryItem_model_js_1.default.findOne({ slug }))
                slug = `${slug}-${Date.now().toString(36)}`;
            const item = yield GalleryItem_model_js_1.default.create({
                title: itemTitle.slice(0, 140),
                slug,
                caption: (picked.length === 1 && caption) || v.caption || "",
                media: {
                    url: v.permalink || v.embedUrl,
                    mediaType: "reel",
                    thumbnailUrl: yield persistThumbnail(v.thumbnailUrl),
                    durationSec: v.durationSec,
                    source: v.provider,
                    externalId: v.externalId,
                    embedUrl: v.embedUrl,
                    permalink: v.permalink,
                },
                kind: "reel",
                productId: tagFor[v.externalId],
                tags: parseTags(tags).length ? parseTags(tags) : [tagFor[v.externalId] ? "product" : "impact"],
                charityId: authorRole === "CHARITY" ? authorId : undefined,
                authorId,
                authorRole,
                authorName: (0, exports.authorDisplayName)(profile, authorRole),
                authorAvatar: (profile === null || profile === void 0 ? void 0 : profile.profileImage) || "",
                status,
                publishedAt: status === "published" ? new Date() : undefined,
                // already on the platform, so no cross-posting back out
                socialPosting: { facebook: false, instagram: false, tiktok: false, twitter: false, autoPostOnPublish: false },
                crossPost: { tiktok: false, instagram: false, youtube: false, facebook: false },
            });
            created.push(item);
        }
        res.status(created.length ? 201 : 200).json({
            message: created.length
                ? `${created.length} video${created.length === 1 ? "" : "s"} ${status === "published" ? "published" : "sent for review"}.`
                : "Already imported.",
            items: created,
            skipped,
        });
    }
    catch (error) {
        console.error("importGalleryItems:", error.message);
        res.status(error.status || 400).json({ message: error.message || "Import failed." });
    }
});
exports.importGalleryItems = importGalleryItems;
