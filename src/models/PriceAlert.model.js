import mongoose from "mongoose";

/**
 * A shopper's alert.
 *   kind "product": tell me when this item gets cheaper (optionally at or below
 *                   targetPrice) or comes back in stock.
 *   kind "deals":   send me new deals and seasonal offers (one per user, no product).
 */
const priceAlertSchema = new mongoose.Schema(
	{
		user: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
		userType: { type: String, enum: ["USER", "CHARITY", "ADMIN"], default: "USER" },
		kind: { type: String, enum: ["product", "deals"], default: "product" },
		product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", index: true },
		priceAtSignup: { type: Number },
		targetPrice: { type: Number, min: 0 },
		active: { type: Boolean, default: true, index: true },
		lastNotifiedAt: { type: Date },
		lastNotifiedPrice: { type: Number },
		/** campaign keys already announced to this subscriber */
		announced: [{ type: String }],
	},
	{ timestamps: true },
);
priceAlertSchema.index({ user: 1, kind: 1, product: 1 }, { unique: true });

export default mongoose.models.PriceAlert || mongoose.model("PriceAlert", priceAlertSchema);
