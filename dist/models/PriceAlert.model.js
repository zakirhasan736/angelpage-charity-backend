"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importDefault(require("mongoose"));
/**
 * A shopper's alert.
 *   kind "product": tell me when this item gets cheaper (optionally at or below
 *                   targetPrice) or comes back in stock.
 *   kind "deals":   send me new deals and seasonal offers (one per user, no product).
 */
const priceAlertSchema = new mongoose_1.default.Schema({
    user: { type: mongoose_1.default.Schema.Types.ObjectId, required: true, index: true },
    userType: { type: String, enum: ["USER", "CHARITY", "ADMIN"], default: "USER" },
    kind: { type: String, enum: ["product", "deals"], default: "product" },
    product: { type: mongoose_1.default.Schema.Types.ObjectId, ref: "Product", index: true },
    priceAtSignup: { type: Number },
    targetPrice: { type: Number, min: 0 },
    active: { type: Boolean, default: true, index: true },
    lastNotifiedAt: { type: Date },
    lastNotifiedPrice: { type: Number },
    /** campaign keys already announced to this subscriber */
    announced: [{ type: String }],
}, { timestamps: true });
priceAlertSchema.index({ user: 1, kind: 1, product: 1 }, { unique: true });
exports.default = mongoose_1.default.models.PriceAlert || mongoose_1.default.model("PriceAlert", priceAlertSchema);
