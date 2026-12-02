"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GalleryComment = exports.GalleryLike = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
/** One like per signed-in account per gallery item (reel, photo, document). */
const galleryLikeSchema = new mongoose_1.default.Schema({
    itemId: { type: mongoose_1.default.Schema.Types.ObjectId, ref: "GalleryItem", required: true },
    accountId: { type: mongoose_1.default.Schema.Types.ObjectId, required: true },
    accountRole: { type: String, required: true },
}, { timestamps: true });
galleryLikeSchema.index({ itemId: 1, accountId: 1 }, { unique: true });
galleryLikeSchema.index({ accountId: 1, createdAt: -1 });
const galleryCommentSchema = new mongoose_1.default.Schema({
    itemId: { type: mongoose_1.default.Schema.Types.ObjectId, ref: "GalleryItem", required: true, index: true },
    authorId: { type: mongoose_1.default.Schema.Types.ObjectId, required: true },
    authorRole: { type: String, required: true },
    // display copies, so the public list needs no joins
    authorName: { type: String, default: "" },
    authorAvatar: { type: String, default: "" },
    body: { type: String, required: true, trim: true, maxlength: 500 },
    status: { type: String, enum: ["visible", "removed"], default: "visible", index: true },
}, { timestamps: true });
galleryCommentSchema.index({ itemId: 1, status: 1, createdAt: -1 });
galleryCommentSchema.index({ authorId: 1, createdAt: -1 });
exports.GalleryLike = mongoose_1.default.models.GalleryLike || mongoose_1.default.model("GalleryLike", galleryLikeSchema);
exports.GalleryComment = mongoose_1.default.models.GalleryComment || mongoose_1.default.model("GalleryComment", galleryCommentSchema);
