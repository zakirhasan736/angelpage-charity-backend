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
exports.removeComment = exports.addComment = exports.listComments = exports.getMyLikes = exports.toggleLike = void 0;
/**
 * Likes and comments on published gallery items (reels, photos, documents).
 *
 * Anyone can read the counts and comments; liking and commenting need a
 * signed-in account, one like per account per item.
 */
const mongoose_1 = __importDefault(require("mongoose"));
const GalleryItem_model_js_1 = __importDefault(require("../../models/GalleryItem.model.js"));
const GalleryEngagement_model_js_1 = require("../../models/GalleryEngagement.model.js");
const adminRoles_js_1 = require("../../constants/adminRoles.js");
const charityAccess_js_1 = require("../../utils/charityAccess.js");
const gallery_controller_js_1 = require("./gallery.controller.js");
const COMMENT_MAX = 500;
const COMMENTS_PER_HOUR = 30;
const PAGE = 20;
/** The identity an account likes and comments as (charity staff act as their charity). */
const accountOf = (user) => {
    if ((0, charityAccess_js_1.isCharityAccountRole)(user.role)) {
        return { accountId: (0, charityAccess_js_1.resolveCharityId)(user), accountRole: "CHARITY" };
    }
    return { accountId: user.userId, accountRole: (0, adminRoles_js_1.isAdminRole)(user.role) ? "ADMIN" : user.role };
};
const findPublished = (id) => __awaiter(void 0, void 0, void 0, function* () {
    if (!mongoose_1.default.isValidObjectId(id))
        return null;
    return GalleryItem_model_js_1.default.findOne({ _id: id, status: "published" }).select("_id likeCount commentCount");
});
const publicComment = (c) => ({
    _id: c._id,
    authorId: c.authorId,
    body: c.body,
    authorName: c.authorName,
    authorAvatar: c.authorAvatar,
    authorRole: c.authorRole,
    createdAt: c.createdAt,
});
/** POST /gallery/:id/like  { liked?: boolean }  -> { liked, likeCount } */
const toggleLike = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const item = yield findPublished(req.params.id);
        if (!item)
            return res.status(404).json({ message: "That post isn't available." });
        const { accountId, accountRole } = accountOf(req.user);
        if (!accountId)
            return res.status(403).json({ message: "Sign in to like posts." });
        const existing = yield GalleryEngagement_model_js_1.GalleryLike.findOne({ itemId: item._id, accountId });
        const want = typeof ((_a = req.body) === null || _a === void 0 ? void 0 : _a.liked) === "boolean" ? req.body.liked : !existing;
        if (want && !existing) {
            try {
                yield GalleryEngagement_model_js_1.GalleryLike.create({ itemId: item._id, accountId, accountRole });
                yield GalleryItem_model_js_1.default.updateOne({ _id: item._id }, { $inc: { likeCount: 1 } });
            }
            catch (e) {
                if ((e === null || e === void 0 ? void 0 : e.code) !== 11000)
                    throw e; // a double tap already liked it
            }
        }
        else if (!want && existing) {
            const del = yield GalleryEngagement_model_js_1.GalleryLike.deleteOne({ _id: existing._id });
            if (del.deletedCount) {
                yield GalleryItem_model_js_1.default.updateOne({ _id: item._id, likeCount: { $gt: 0 } }, { $inc: { likeCount: -1 } });
            }
        }
        const fresh = yield GalleryItem_model_js_1.default.findById(item._id).select("likeCount").lean();
        return res.json({ liked: want, likeCount: (fresh === null || fresh === void 0 ? void 0 : fresh.likeCount) || 0 });
    }
    catch (error) {
        console.error("toggleLike", error);
        return res.status(500).json({ message: "Couldn't save your like. Try again." });
    }
});
exports.toggleLike = toggleLike;
/** GET /gallery/likes/mine?ids=a,b,c -> { liked: [ids] } */
const getMyLikes = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { accountId } = accountOf(req.user);
        const ids = String(req.query.ids || "")
            .split(",")
            .filter((x) => mongoose_1.default.isValidObjectId(x))
            .slice(0, 100);
        if (!ids.length || !accountId)
            return res.json({ liked: [] });
        const rows = yield GalleryEngagement_model_js_1.GalleryLike.find({ accountId, itemId: { $in: ids } }).select("itemId").lean();
        return res.json({ liked: rows.map((r) => String(r.itemId)) });
    }
    catch (error) {
        console.error("getMyLikes", error);
        return res.status(500).json({ message: "Couldn't load your likes." });
    }
});
exports.getMyLikes = getMyLikes;
/** GET /gallery/:id/comments?before=<ISO date> -> { comments, total, nextBefore } (public) */
const listComments = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const item = yield findPublished(req.params.id);
        if (!item)
            return res.status(404).json({ message: "That post isn't available." });
        const filter = { itemId: item._id, status: "visible" };
        const before = req.query.before ? new Date(String(req.query.before)) : null;
        if (before && !Number.isNaN(before.getTime()))
            filter.createdAt = { $lt: before };
        const rows = yield GalleryEngagement_model_js_1.GalleryComment.find(filter).sort({ createdAt: -1 }).limit(PAGE + 1).lean();
        const more = rows.length > PAGE;
        const page = rows.slice(0, PAGE);
        return res.json({
            comments: page.map(publicComment),
            total: item.commentCount || 0,
            nextBefore: more ? page[page.length - 1].createdAt : null,
        });
    }
    catch (error) {
        console.error("listComments", error);
        return res.status(500).json({ message: "Couldn't load comments." });
    }
});
exports.listComments = listComments;
/** POST /gallery/:id/comments { body } -> { comment, commentCount } */
const addComment = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const item = yield findPublished(req.params.id);
        if (!item)
            return res.status(404).json({ message: "That post isn't available." });
        const body = String(((_a = req.body) === null || _a === void 0 ? void 0 : _a.body) || "").replace(/\s+\n/g, "\n").trim();
        if (!body)
            return res.status(400).json({ message: "Write a comment first." });
        if (body.length > COMMENT_MAX) {
            return res.status(400).json({ message: `Comments can be up to ${COMMENT_MAX} characters.` });
        }
        const { accountId, accountRole } = accountOf(req.user);
        if (!accountId)
            return res.status(403).json({ message: "Sign in to comment." });
        const recent = yield GalleryEngagement_model_js_1.GalleryComment.countDocuments({
            authorId: accountId,
            createdAt: { $gt: new Date(Date.now() - 60 * 60 * 1000) },
        });
        if (recent >= COMMENTS_PER_HOUR) {
            return res.status(429).json({ message: "You're commenting a lot. Take a short break and try again." });
        }
        const profile = yield (0, gallery_controller_js_1.getAuthorProfile)(accountId, accountRole);
        const comment = yield GalleryEngagement_model_js_1.GalleryComment.create({
            itemId: item._id,
            authorId: accountId,
            authorRole: accountRole,
            authorName: (0, gallery_controller_js_1.authorDisplayName)(profile, accountRole),
            authorAvatar: (profile === null || profile === void 0 ? void 0 : profile.profileImage) || "",
            body,
        });
        const fresh = yield GalleryItem_model_js_1.default.findByIdAndUpdate(item._id, { $inc: { commentCount: 1 } }, { new: true })
            .select("commentCount")
            .lean();
        return res.status(201).json({ comment: publicComment(comment), commentCount: (fresh === null || fresh === void 0 ? void 0 : fresh.commentCount) || 0 });
    }
    catch (error) {
        console.error("addComment", error);
        return res.status(500).json({ message: "Couldn't post your comment. Try again." });
    }
});
exports.addComment = addComment;
/** DELETE /gallery/:id/comments/:commentId  (the author, or an admin) */
const removeComment = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { id, commentId } = req.params;
        if (!mongoose_1.default.isValidObjectId(id) || !mongoose_1.default.isValidObjectId(commentId)) {
            return res.status(404).json({ message: "Comment not found." });
        }
        const comment = yield GalleryEngagement_model_js_1.GalleryComment.findOne({ _id: commentId, itemId: id, status: "visible" });
        if (!comment)
            return res.status(404).json({ message: "Comment not found." });
        const { accountId } = accountOf(req.user);
        if (String(comment.authorId) !== String(accountId) && !(0, adminRoles_js_1.isAdminRole)(req.user.role)) {
            return res.status(403).json({ message: "You can only delete your own comments." });
        }
        comment.status = "removed";
        yield comment.save();
        const fresh = yield GalleryItem_model_js_1.default.findOneAndUpdate({ _id: id, commentCount: { $gt: 0 } }, { $inc: { commentCount: -1 } }, { new: true })
            .select("commentCount")
            .lean();
        return res.json({ success: true, commentCount: (fresh === null || fresh === void 0 ? void 0 : fresh.commentCount) || 0 });
    }
    catch (error) {
        console.error("removeComment", error);
        return res.status(500).json({ message: "Couldn't delete the comment." });
    }
});
exports.removeComment = removeComment;
