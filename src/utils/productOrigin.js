/**
 * Where a product comes from, so shoppers always know who sells it:
 *
 *   amazon     partner link to Amazon (affiliate)
 *   ebay       partner link to eBay (affiliate or eBay redirect)
 *   store      partner link to any other online store (seller "link" listings, feeds)
 *   charity    sold on Angelpage by a charity's own storefront
 *   seller     sold on Angelpage by an individual seller (supports a charity)
 *   angelpage  sold on Angelpage by the Angelpage team (admin listings)
 *
 * The first three leave Angelpage to buy; the last three use our checkout.
 * `originQuery` turns the same rules into a Mongo filter for listing pages.
 */
import Admin from "../models/Admin.model";
import { affiliateOutUrl } from "./affiliateUrl.js";

export const ORIGINS = ["amazon", "ebay", "store", "charity", "seller", "angelpage"];
export const PARTNER_ORIGINS = ["amazon", "ebay", "store"];

const AMAZON_RE = /(^|\.)amazon\.|(^|\.)amzn\.(to|com)|a\.co$/i;
const EBAY_RE = /(^|\.)ebay\.|ebay\.us$/i;
// Mongo regex on the stored link (host part only roughly; good enough to filter)
const AMAZON_URL = /^https?:\/\/([a-z0-9-]+\.)*(amazon\.[a-z.]+|amzn\.(to|com)|a\.co)(\/|$|\?)/i;
const EBAY_URL = /^https?:\/\/([a-z0-9-]+\.)*(ebay\.[a-z.]+|ebay\.us)(\/|$|\?)/i;

const hostOf = url => {
	try {
		return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
	} catch {
		return "";
	}
};

const idOf = v => {
	if (!v) return "";
	if (typeof v === "object" && v._id) return String(v._id);
	return String(v);
};

let adminCache = { ids: new Set(), at: 0 };
/** Admin account ids (cached 10 min): their direct listings are "Angelpage". */
export async function adminIdSet() {
	if (Date.now() - adminCache.at < 10 * 60 * 1000) return adminCache.ids;
	try {
		const ids = await Admin.find({}).distinct("_id");
		adminCache = { ids: new Set(ids.map(String)), at: Date.now() };
	} catch {
		adminCache = { ids: adminCache.ids, at: Date.now() };
	}
	return adminCache.ids;
}

const isRedirect = p => p?.checkoutMode === "ebay_redirect" || p?.checkoutMode === "affiliate_redirect";

/**
 * @param product  a product doc or plain object (seller/charity may be populated)
 * @param ctx      { adminIds?: Set<string>, sellerId?: string } raw seller id when populate dropped it
 * @returns {{ type: string, label: string, partner: boolean, host?: string, charityName?: string, storefrontId?: string }}
 */
export function productOrigin(product, ctx = {}) {
	if (!product) return { type: "angelpage", label: "Angelpage", partner: false };
	if (isRedirect(product)) {
		const url = affiliateOutUrl(product) || "";
		const host = hostOf(url);
		if (product.checkoutMode === "ebay_redirect" || EBAY_RE.test(host)) {
			return { type: "ebay", label: "eBay", partner: true, host };
		}
		if (AMAZON_RE.test(host)) return { type: "amazon", label: "Amazon", partner: true, host };
		const label = product.affiliateStoreName || host || "Partner store";
		return { type: "store", label, partner: true, host };
	}

	// sample direct-sale items say what kind of seller they stand for, without naming anyone real
	if (product.isDemo && product.demoOrigin?.type) {
		return { type: product.demoOrigin.type, label: product.demoOrigin.label || "Sample", partner: false };
	}

	const sellerId = ctx.sellerId || idOf(product.seller);
	const charityId = idOf(product.charity);
	const charity = product.charity && typeof product.charity === "object" ? product.charity : null;
	if (charityId && (!sellerId || sellerId === charityId)) {
		return {
			type: "charity",
			label: charity?.charityName || "Charity shop",
			partner: false,
			charityName: charity?.charityName,
			storefrontId: charity?.storefrontId ? String(charity.storefrontId) : undefined,
		};
	}
	if (sellerId && ctx.adminIds?.has(sellerId)) {
		return { type: "angelpage", label: "Angelpage", partner: false };
	}
	if (sellerId) {
		const s = product.seller && typeof product.seller === "object" ? product.seller : null;
		const name = [s?.firstName, s?.lastName].filter(Boolean).join(" ");
		return { type: "seller", label: name || "Independent seller", partner: false, charityName: charity?.charityName };
	}
	return { type: "angelpage", label: "Angelpage", partner: false };
}

/** Raw seller id even after populate() replaced it with null (charity/admin ids). */
export const rawSellerId = doc => {
	try {
		const populated = typeof doc?.populated === "function" ? doc.populated("seller") : null;
		return idOf(populated || doc?.seller);
	} catch {
		return idOf(doc?.seller);
	}
};

const DIRECT = { checkoutMode: { $nin: ["ebay_redirect", "affiliate_redirect"] } };

/** Mongo filter for one origin (or a comma list). Returns null when nothing valid was asked for. */
export async function originQuery(raw) {
	const wanted = String(raw || "")
		.split(",")
		.map(s => s.trim().toLowerCase())
		.filter(s => ORIGINS.includes(s));
	if (!wanted.length) return null;

	const adminIds = [...(await adminIdSet())];
	const toObjectIds = adminIds; // strings work in $in against ObjectId via casting
	const clauses = wanted.map(type => {
		switch (type) {
			case "amazon":
				return { checkoutMode: "affiliate_redirect", affiliateUrl: AMAZON_URL };
			case "ebay":
				return {
					$or: [
						{ checkoutMode: "ebay_redirect" },
						{ checkoutMode: "affiliate_redirect", affiliateUrl: EBAY_URL },
					],
				};
			case "store":
				return {
					checkoutMode: "affiliate_redirect",
					affiliateUrl: { $not: AMAZON_URL, $exists: true },
					$nor: [{ affiliateUrl: EBAY_URL }],
				};
			case "charity":
				return {
					...DIRECT,
					charity: { $exists: true, $ne: null },
					$expr: { $eq: ["$seller", "$charity"] },
				};
			case "angelpage":
				return { ...DIRECT, seller: { $in: toObjectIds } };
			case "seller":
			default:
				return {
					...DIRECT,
					seller: { $exists: true, $ne: null, $nin: toObjectIds },
					$expr: { $ne: ["$seller", "$charity"] },
				};
		}
	});
	// samples: direct-sale demo items carry their kind in demoOrigin
	const withDemo = wanted.map((type, k) => {
		if (type === "charity" || type === "seller") {
			return { $or: [clauses[k], { ...DIRECT, isDemo: true, "demoOrigin.type": type }] };
		}
		if (type === "angelpage") {
			return { $or: [clauses[k], { ...DIRECT, isDemo: true, seller: { $exists: false }, "demoOrigin.type": { $exists: false } }] };
		}
		return clauses[k];
	});
	return withDemo.length === 1 ? withDemo[0] : { $or: withDemo };
}

/** Recently cut prices or a higher "was" price: what the deals pages show. */
export const DEAL_WINDOW_DAYS = 30;
export const dealQuery = () => ({
	$or: [
		{ $expr: { $gt: [{ $ifNull: ["$compareAtPrice", 0] }, "$price"] } },
		{ priceDroppedAt: { $gte: new Date(Date.now() - DEAL_WINDOW_DAYS * 864e5) } },
	],
});

/** Percent off for a product, from its "was" price or last price before a cut. */
export function dealInfo(p) {
	const price = Number(p?.price) || 0;
	const recentDrop =
		p?.priceDroppedAt && Date.now() - new Date(p.priceDroppedAt).getTime() < DEAL_WINDOW_DAYS * 864e5;
	const was = Math.max(Number(p?.compareAtPrice) || 0, recentDrop ? Number(p?.previousPrice) || 0 : 0);
	if (!price || was <= price) return null;
	return { wasPrice: was, percentOff: Math.round(((was - price) / was) * 100) };
}
