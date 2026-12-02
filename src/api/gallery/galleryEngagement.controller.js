/**
 * Likes and comments on published gallery items (reels, photos, documents).
 *
 * Anyone can read the counts and comments; liking and commenting need a
 * signed-in account, one like per account per item.
 */
import mongoose from "mongoose";
import GalleryItem from "../../models/GalleryItem.model.js";
import { GalleryLike, GalleryComment } from "../../models/GalleryEngagement.model.js";
import { isAdminRole } from "../../constants/adminRoles.js";
import { resolveCharityId, isCharityAccountRole } from "../../utils/charityAccess.js";
import { getAuthorProfile, authorDisplayName } from "./gallery.controller.js";

const COMMENT_MAX = 500;
const COMMENTS_PER_HOUR = 30;
const PAGE = 20;

/** The identity an account likes and comments as (charity staff act as their charity). */
const accountOf = (user) => {
	if (isCharityAccountRole(user.role)) {
		return { accountId: resolveCharityId(user), accountRole: "CHARITY" };
	}
	return { accountId: user.userId, accountRole: isAdminRole(user.role) ? "ADMIN" : user.role };
};

const findPublished = async (id) => {
	if (!mongoose.isValidObjectId(id)) return null;
	return GalleryItem.findOne({ _id: id, status: "published" }).select("_id likeCount commentCount");
};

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
export const toggleLike = async (req, res) => {
	try {
		const item = await findPublished(req.params.id);
		if (!item) return res.status(404).json({ message: "That post isn't available." });
		const { accountId, accountRole } = accountOf(req.user);
		if (!accountId) return res.status(403).json({ message: "Sign in to like posts." });

		const existing = await GalleryLike.findOne({ itemId: item._id, accountId });
		const want = typeof req.body?.liked === "boolean" ? req.body.liked : !existing;

		if (want && !existing) {
			try {
				await GalleryLike.create({ itemId: item._id, accountId, accountRole });
				await GalleryItem.updateOne({ _id: item._id }, { $inc: { likeCount: 1 } });
			} catch (e) {
				if (e?.code !== 11000) throw e; // a double tap already liked it
			}
		} else if (!want && existing) {
			const del = await GalleryLike.deleteOne({ _id: existing._id });
			if (del.deletedCount) {
				await GalleryItem.updateOne({ _id: item._id, likeCount: { $gt: 0 } }, { $inc: { likeCount: -1 } });
			}
		}
		const fresh = await GalleryItem.findById(item._id).select("likeCount").lean();
		return res.json({ liked: want, likeCount: fresh?.likeCount || 0 });
	} catch (error) {
		console.error("toggleLike", error);
		return res.status(500).json({ message: "Couldn't save your like. Try again." });
	}
};

/** GET /gallery/likes/mine?ids=a,b,c -> { liked: [ids] } */
export const getMyLikes = async (req, res) => {
	try {
		const { accountId } = accountOf(req.user);
		const ids = String(req.query.ids || "")
			.split(",")
			.filter((x) => mongoose.isValidObjectId(x))
			.slice(0, 100);
		if (!ids.length || !accountId) return res.json({ liked: [] });
		const rows = await GalleryLike.find({ accountId, itemId: { $in: ids } }).select("itemId").lean();
		return res.json({ liked: rows.map((r) => String(r.itemId)) });
	} catch (error) {
		console.error("getMyLikes", error);
		return res.status(500).json({ message: "Couldn't load your likes." });
	}
};

/** GET /gallery/:id/comments?before=<ISO date> -> { comments, total, nextBefore } (public) */
export const listComments = async (req, res) => {
	try {
		const item = await findPublished(req.params.id);
		if (!item) return res.status(404).json({ message: "That post isn't available." });
		const filter = { itemId: item._id, status: "visible" };
		const before = req.query.before ? new Date(String(req.query.before)) : null;
		if (before && !Number.isNaN(before.getTime())) filter.createdAt = { $lt: before };
		const rows = await GalleryComment.find(filter).sort({ createdAt: -1 }).limit(PAGE + 1).lean();
		const more = rows.length > PAGE;
		const page = rows.slice(0, PAGE);
		return res.json({
			comments: page.map(publicComment),
			total: item.commentCount || 0,
			nextBefore: more ? page[page.length - 1].createdAt : null,
		});
	} catch (error) {
		console.error("listComments", error);
		return res.status(500).json({ message: "Couldn't load comments." });
	}
};

/** POST /gallery/:id/comments { body } -> { comment, commentCount } */
export const addComment = async (req, res) => {
	try {
		const item = await findPublished(req.params.id);
		if (!item) return res.status(404).json({ message: "That post isn't available." });
		const body = String(req.body?.body || "").replace(/\s+\n/g, "\n").trim();
		if (!body) return res.status(400).json({ message: "Write a comment first." });
		if (body.length > COMMENT_MAX) {
			return res.status(400).json({ message: `Comments can be up to ${COMMENT_MAX} characters.` });
		}

		const { accountId, accountRole } = accountOf(req.user);
		if (!accountId) return res.status(403).json({ message: "Sign in to comment." });

		const recent = await GalleryComment.countDocuments({
			authorId: accountId,
			createdAt: { $gt: new Date(Date.now() - 60 * 60 * 1000) },
		});
		if (recent >= COMMENTS_PER_HOUR) {
			return res.status(429).json({ message: "You're commenting a lot. Take a short break and try again." });
		}

		const profile = await getAuthorProfile(accountId, accountRole);
		const comment = await GalleryComment.create({
			itemId: item._id,
			authorId: accountId,
			authorRole: accountRole,
			authorName: authorDisplayName(profile, accountRole),
			authorAvatar: profile?.profileImage || "",
			body,
		});
		const fresh = await GalleryItem.findByIdAndUpdate(item._id, { $inc: { commentCount: 1 } }, { new: true })
			.select("commentCount")
			.lean();
		return res.status(201).json({ comment: publicComment(comment), commentCount: fresh?.commentCount || 0 });
	} catch (error) {
		console.error("addComment", error);
		return res.status(500).json({ message: "Couldn't post your comment. Try again." });
	}
};

/** DELETE /gallery/:id/comments/:commentId  (the author, or an admin) */
export const removeComment = async (req, res) => {
	try {
		const { id, commentId } = req.params;
		if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(commentId)) {
			return res.status(404).json({ message: "Comment not found." });
		}
		const comment = await GalleryComment.findOne({ _id: commentId, itemId: id, status: "visible" });
		if (!comment) return res.status(404).json({ message: "Comment not found." });
		const { accountId } = accountOf(req.user);
		if (String(comment.authorId) !== String(accountId) && !isAdminRole(req.user.role)) {
			return res.status(403).json({ message: "You can only delete your own comments." });
		}
		comment.status = "removed";
		await comment.save();
		const fresh = await GalleryItem.findOneAndUpdate(
			{ _id: id, commentCount: { $gt: 0 } },
			{ $inc: { commentCount: -1 } },
			{ new: true },
		)
			.select("commentCount")
			.lean();
		return res.json({ success: true, commentCount: fresh?.commentCount || 0 });
	} catch (error) {
		console.error("removeComment", error);
		return res.status(500).json({ message: "Couldn't delete the comment." });
	}
};
