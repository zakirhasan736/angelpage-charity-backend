"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importDefault(require("mongoose"));
/**
 * A creator's linked TikTok / Instagram / YouTube account, used only to list
 * their own past videos so they can import them as Angelpage reels.
 * Tokens are stored encrypted (utils/credentialCrypto) and never returned.
 */
const socialConnectionSchema = new mongoose_1.default.Schema({
    ownerId: { type: mongoose_1.default.Schema.Types.ObjectId, required: true, index: true },
    ownerRole: { type: String, enum: ["USER", "CHARITY", "ADMIN"], required: true },
    provider: {
        type: String,
        enum: ["tiktok", "instagram", "youtube", "facebook", "linkedin", "twitter"],
        required: true,
    },
    accountId: { type: String, default: "" },
    accountName: { type: String, default: "" },
    accountAvatar: { type: String, default: "" },
    accessTokenEncrypted: { type: String, select: false },
    refreshTokenEncrypted: { type: String, select: false },
    expiresAt: { type: Date },
    scopes: [{ type: String }],
    // e.g. the Facebook Pages granted (id, name); the first is the one we post to
    meta: { type: mongoose_1.default.Schema.Types.Mixed, default: {} },
}, { timestamps: true });
socialConnectionSchema.index({ ownerId: 1, ownerRole: 1, provider: 1 }, { unique: true });
exports.default = mongoose_1.default.model("SocialConnection", socialConnectionSchema);
