"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importDefault(require("mongoose"));
const mediaSchema = new mongoose_1.default.Schema({
    url: { type: String, required: true },
    publicId: { type: String, default: "" },
    mediaType: {
        type: String,
        enum: ["image", "video", "reel", "document"],
        required: true,
    },
    mimeType: { type: String, default: "" },
    thumbnailUrl: { type: String, default: "" },
    durationSec: { type: Number },
    altText: { type: String, default: "" },
    // where the video lives: our own upload, or embedded from a platform
    source: {
        type: String,
        enum: ["upload", "tiktok", "instagram", "youtube"],
        default: "upload",
    },
    externalId: { type: String, default: "" },
    embedUrl: { type: String, default: "" },
    permalink: { type: String, default: "" },
}, { _id: false });
const galleryItemSchema = new mongoose_1.default.Schema({
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, index: true },
    caption: { type: String, default: "" },
    media: { type: mediaSchema, required: true },
    kind: {
        type: String,
        enum: ["reel", "photo", "document"],
        default: "photo",
        index: true,
    },
    tags: [{ type: String }],
    productId: {
        type: mongoose_1.default.Schema.Types.ObjectId,
        ref: "Product",
        index: true,
    },
    charityId: { type: mongoose_1.default.Schema.Types.ObjectId, ref: "Charity" },
    authorId: { type: mongoose_1.default.Schema.Types.ObjectId, required: true, index: true },
    authorRole: {
        type: String,
        enum: ["USER", "CHARITY", "ADMIN"],
        required: true,
    },
    authorName: { type: String, default: "" },
    authorAvatar: { type: String, default: "" },
    status: {
        type: String,
        enum: ["draft", "pending_review", "published", "rejected"],
        default: "pending_review",
        index: true,
    },
    publishedAt: { type: Date },
    featured: { type: Boolean, default: false },
    // sample reel from `npm run seed:demo`
    isDemo: { type: Boolean, default: false, index: true },
    viewCount: { type: Number, default: 0 },
    // post this reel to the author's own connected accounts when published
    crossPost: {
        tiktok: { type: Boolean, default: true },
        instagram: { type: Boolean, default: true },
        youtube: { type: Boolean, default: true },
        facebook: { type: Boolean, default: true },
    },
    socialPosting: {
        facebook: { type: Boolean, default: true },
        instagram: { type: Boolean, default: true },
        tiktok: { type: Boolean, default: false },
        twitter: { type: Boolean, default: false },
        autoPostOnPublish: { type: Boolean, default: true },
    },
}, { timestamps: true });
galleryItemSchema.index({ status: 1, publishedAt: -1 });
galleryItemSchema.index({ kind: 1, status: 1 });
// one import per external video per author
galleryItemSchema.index({ authorId: 1, "media.source": 1, "media.externalId": 1 }, { unique: true, partialFilterExpression: { "media.externalId": { $gt: "" } } });
exports.default = mongoose_1.default.model("GalleryItem", galleryItemSchema);
