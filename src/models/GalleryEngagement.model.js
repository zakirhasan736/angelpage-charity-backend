import mongoose from "mongoose";

/** One like per signed-in account per gallery item (reel, photo, document). */
const galleryLikeSchema = new mongoose.Schema(
	{
		itemId: { type: mongoose.Schema.Types.ObjectId, ref: "GalleryItem", required: true },
		accountId: { type: mongoose.Schema.Types.ObjectId, required: true },
		accountRole: { type: String, required: true },
	},
	{ timestamps: true },
);
galleryLikeSchema.index({ itemId: 1, accountId: 1 }, { unique: true });
galleryLikeSchema.index({ accountId: 1, createdAt: -1 });

const galleryCommentSchema = new mongoose.Schema(
	{
		itemId: { type: mongoose.Schema.Types.ObjectId, ref: "GalleryItem", required: true, index: true },
		authorId: { type: mongoose.Schema.Types.ObjectId, required: true },
		authorRole: { type: String, required: true },
		// display copies, so the public list needs no joins
		authorName: { type: String, default: "" },
		authorAvatar: { type: String, default: "" },
		body: { type: String, required: true, trim: true, maxlength: 500 },
		status: { type: String, enum: ["visible", "removed"], default: "visible", index: true },
	},
	{ timestamps: true },
);
galleryCommentSchema.index({ itemId: 1, status: 1, createdAt: -1 });
galleryCommentSchema.index({ authorId: 1, createdAt: -1 });

export const GalleryLike = mongoose.models.GalleryLike || mongoose.model("GalleryLike", galleryLikeSchema);
export const GalleryComment =
	mongoose.models.GalleryComment || mongoose.model("GalleryComment", galleryCommentSchema);
