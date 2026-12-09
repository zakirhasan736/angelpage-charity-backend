import PriceAlert from "../models/PriceAlert.model.js";
import Favorite from "../models/Favorite.model";
import { pushNotification } from "../utils/notifyUser.js";

const money = n => `$${Number(n).toFixed(2)}`;
const productLink = p => `/product/${p.slug || p._id}`;

/**
 * An item got cheaper. Tell everyone with a matching alert, plus shoppers who
 * saved it to favourites (once a day per item at most).
 */
export async function notifyPriceDrop(product, fromPrice) {
	const price = Number(product.price);
	if (!price || !(fromPrice > price)) return 0;
	const pct = Math.round(((fromPrice - price) / fromPrice) * 100);
	if (pct < 1) return 0;
	const name = product.name || "An item you’re watching";
	const metadata = {
		productId: String(product._id),
		slug: product.slug,
		url: productLink(product),
		price,
		previousPrice: fromPrice,
		percentOff: pct,
	};

	const alerts = await PriceAlert.find({ product: product._id, kind: "product", active: true }).lean();
	const told = new Set();
	for (const a of alerts) {
		if (a.targetPrice && price > a.targetPrice) continue; // not low enough yet
		if (a.lastNotifiedPrice && price >= a.lastNotifiedPrice) continue; // already told about this price
		told.add(String(a.user));
		await pushNotification({
			recipientId: a.user,
			recipientType: a.userType || "USER",
			notificationType: "PRICE_DROP",
			message: `${name} is now ${money(price)} (was ${money(fromPrice)}, ${pct}% off).`,
			metadata,
		}).catch(() => null);
		await PriceAlert.updateOne(
			{ _id: a._id },
			{ lastNotifiedAt: new Date(), lastNotifiedPrice: price, ...(a.targetPrice ? { active: false } : {}) },
		);
	}

	// favourites: a softer nudge, only for cuts worth hearing about (5%+)
	if (pct >= 5) {
		const favs = await Favorite.find({ items: { $elemMatch: { itemId: String(product._id), type: "Product" } } })
			.select("user")
			.lean();
		for (const f of favs) {
			if (!f.user || told.has(String(f.user))) continue;
			told.add(String(f.user));
			await pushNotification({
				recipientId: f.user,
				recipientType: "USER",
				notificationType: "PRICE_DROP",
				message: `Price drop on a saved item: ${name} is now ${money(price)} (${pct}% off).`,
				metadata,
			}).catch(() => null);
		}
	}
	return told.size;
}

export async function notifyBackInStock(product) {
	const alerts = await PriceAlert.find({ product: product._id, kind: "product", active: true }).lean();
	for (const a of alerts) {
		await pushNotification({
			recipientId: a.user,
			recipientType: a.userType || "USER",
			notificationType: "BACK_IN_STOCK",
			message: `${product.name || "An item you’re watching"} is back in stock at ${money(product.price)}.`,
			metadata: { productId: String(product._id), slug: product.slug, url: productLink(product) },
		}).catch(() => null);
	}
	return alerts.length;
}

/** Announce a campaign (Eid, Christmas, Black Friday…) to deal-alert subscribers, once each. */
export async function announceCampaign(campaign) {
	const subs = await PriceAlert.find({ kind: "deals", active: true, announced: { $ne: campaign.key } })
		.select("user userType")
		.lean();
	for (const s of subs) {
		await pushNotification({
			recipientId: s.user,
			recipientType: s.userType || "USER",
			notificationType: "DEAL_ALERT",
			message: campaign.pushMessage || `${campaign.name}: ${campaign.headline}`,
			metadata: { campaign: campaign.key, url: `/deals/${campaign.key}` },
		}).catch(() => null);
	}
	if (subs.length) {
		await PriceAlert.updateMany({ _id: { $in: subs.map(s => s._id) } }, { $addToSet: { announced: campaign.key } });
	}
	return subs.length;
}
