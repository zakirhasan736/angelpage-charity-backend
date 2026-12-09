import mongoose from "mongoose";
import PriceAlert from "../../models/PriceAlert.model.js";
import Product from "../../models/Product.model";
import { resolveProductLookup } from "../../utils/productSlug.js";

const MAX_ALERTS = 200;
const userTypeOf = role => (role === "CHARITY" ? "CHARITY" : role === "ADMIN" ? "ADMIN" : "USER");

/** GET /alerts: the signed-in shopper's alerts, with current product prices. */
export const listMyAlerts = async (req, res) => {
	try {
		const alerts = await PriceAlert.find({ user: req.user.userId, active: true })
			.populate("product", "name slug price images status isArchived stockRemaining previousPrice priceDroppedAt compareAtPrice")
			.sort({ createdAt: -1 })
			.lean();
		const deals = alerts.find(a => a.kind === "deals");
		res.json({
			dealAlerts: Boolean(deals),
			alerts: alerts
				.filter(a => a.kind === "product" && a.product)
				.map(a => ({
					id: a._id,
					productId: a.product._id,
					targetPrice: a.targetPrice ?? null,
					priceAtSignup: a.priceAtSignup,
					product: a.product,
					createdAt: a.createdAt,
				})),
		});
	} catch (err) {
		res.status(500).json({ message: "Could not load your alerts." });
	}
};

/** POST /alerts { productId, targetPrice? }: watch an item for a price drop / restock. */
export const createProductAlert = async (req, res) => {
	try {
		const { productId } = req.body || {};
		if (!productId) return res.status(400).json({ message: "productId is required." });
		const product = await Product.findOne(resolveProductLookup(String(productId))).select("price status isArchived");
		if (!product) return res.status(404).json({ message: "Product not found." });

		let targetPrice = req.body.targetPrice === undefined || req.body.targetPrice === "" ? undefined : Number(req.body.targetPrice);
		if (targetPrice !== undefined && (!Number.isFinite(targetPrice) || targetPrice <= 0)) {
			return res.status(400).json({ message: "Target price must be a positive number." });
		}
		if (targetPrice !== undefined && targetPrice >= product.price) targetPrice = undefined; // any drop counts

		const count = await PriceAlert.countDocuments({ user: req.user.userId, active: true });
		if (count >= MAX_ALERTS) return res.status(400).json({ message: "You have the maximum number of alerts." });

		const alert = await PriceAlert.findOneAndUpdate(
			{ user: req.user.userId, kind: "product", product: product._id },
			{
				$set: {
					userType: userTypeOf(req.user.role),
					active: true,
					priceAtSignup: product.price,
					targetPrice,
					lastNotifiedPrice: undefined,
				},
			},
			{ upsert: true, new: true, setDefaultsOnInsert: true },
		);
		res.status(201).json({ success: true, alert });
	} catch (err) {
		res.status(500).json({ message: "Could not save the alert." });
	}
};

/** DELETE /alerts/product/:productId */
export const deleteProductAlert = async (req, res) => {
	try {
		const { productId } = req.params;
		if (!mongoose.isValidObjectId(productId)) return res.status(400).json({ message: "Invalid product." });
		await PriceAlert.deleteOne({ user: req.user.userId, kind: "product", product: productId });
		res.json({ success: true });
	} catch {
		res.status(500).json({ message: "Could not remove the alert." });
	}
};

/** PUT /alerts/deals { enabled }: opt in or out of deal and seasonal offer alerts. */
export const setDealAlerts = async (req, res) => {
	try {
		const enabled = req.body?.enabled !== false;
		if (enabled) {
			await PriceAlert.findOneAndUpdate(
				{ user: req.user.userId, kind: "deals", product: null },
				{ $set: { active: true, userType: userTypeOf(req.user.role) } },
				{ upsert: true, setDefaultsOnInsert: true },
			);
		} else {
			await PriceAlert.deleteOne({ user: req.user.userId, kind: "deals", product: null });
		}
		res.json({ success: true, dealAlerts: enabled });
	} catch {
		res.status(500).json({ message: "Could not update deal alerts." });
	}
};

/** GET /alerts/product/:productId: is the shopper watching this item? */
export const getProductAlert = async (req, res) => {
	try {
		const product = await Product.findOne(resolveProductLookup(String(req.params.productId))).select("_id");
		if (!product) return res.json({ watching: false });
		const a = await PriceAlert.findOne({ user: req.user.userId, kind: "product", product: product._id, active: true }).lean();
		res.json({ watching: Boolean(a), targetPrice: a?.targetPrice ?? null });
	} catch {
		res.json({ watching: false });
	}
};
