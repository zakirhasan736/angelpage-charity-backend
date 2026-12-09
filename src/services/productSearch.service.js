/**
 * One product search used by the listing page, deals/campaign pages and the
 * shopping assistant, so all three agree on filters and on how a product is
 * described (who sells it, any deal).
 */
import Product from "../models/Product.model";
import { marketFilter, MARKET_CURRENCY } from "../utils/productMarket.js";
import { adminIdSet, dealInfo, dealQuery, originQuery, productOrigin, rawSellerId } from "../utils/productOrigin.js";

const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function textClauses(terms = []) {
	const unique = [...new Set(terms.filter(Boolean).map(t => String(t).trim()).filter(t => t.length > 1))].slice(0, 12);
	if (!unique.length) return null;
	const or = [];
	for (const t of unique) {
		const re = { $regex: esc(t), $options: "i" };
		or.push({ name: re }, { brand: re }, { category: re }, { subcategory: re }, { additionalInfo: re });
	}
	return { $or: or };
}

const SORTS = {
	newest: { isDemo: 1, createdAt: -1 },
	price_asc: { isDemo: 1, price: 1 },
	price_desc: { isDemo: 1, price: -1 },
	deals: { isDemo: 1, priceDroppedAt: -1, createdAt: -1 },
};

/**
 * @param {object} o
 *   q / terms, category, subcategory, origin (comma list), deals (bool),
 *   minPrice, maxPrice, condition, excludeIds, sort, limit, page, promoted, status, isArchived,
 *   market (US/GB/CA: that regional catalogue only)
 */
export async function searchProducts(o = {}) {
	const and = [
		{ status: o.status || "LIVE" },
		{ isArchived: o.isArchived === undefined ? false : o.isArchived },
	];
	if (o.promoted) and.push({ isPromoted: true });
	const mf = marketFilter(o.market);
	if (mf) and.push(mf);
	if (o.category) and.push({ category: { $regex: `^${esc(o.category)}$`, $options: "i" } });
	if (o.subcategory) and.push({ subcategory: { $regex: `^${esc(o.subcategory)}$`, $options: "i" } });
	if (o.condition) and.push({ condition: { $regex: esc(o.condition), $options: "i" } });
	const min = Number(o.minPrice);
	const max = Number(o.maxPrice);
	if (min > 0 || max > 0) and.push({ price: { ...(min > 0 ? { $gte: min } : {}), ...(max > 0 ? { $lte: max } : {}) } });
	const terms = o.terms || (o.q ? [o.q, ...String(o.q).split(/\s+/).filter(w => w.length > 3)] : []);
	const text = textClauses(terms);
	if (text) and.push(text);
	if (o.origin) {
		const oq = await originQuery(o.origin);
		if (oq) and.push(oq);
	}
	if (o.deals) and.push(dealQuery());
	if (o.excludeIds?.length) and.push({ _id: { $nin: o.excludeIds } });

	const limit = Math.min(200, Math.max(1, Number(o.limit) || 48));
	const page = Math.max(1, Number(o.page) || 1);
	const sort = SORTS[o.sort] || SORTS.newest;
	const query = { $and: and };

	const [docs, total, adminIds] = await Promise.all([
		Product.find(query)
			.populate("seller", "firstName lastName profileImage addresses charityName")
			.populate("charity", "charityName charityID storefrontId profileImage addresses")
			.sort(sort)
			.skip((page - 1) * limit)
			.limit(limit),
		o.count === false ? Promise.resolve(undefined) : Product.countDocuments(query),
		adminIdSet(),
	]);

	return { products: docs.map(d => shapeProduct(d, adminIds)), total, page, limit };
}

/** The public listing shape (seller/charity trimmed) plus `origin` and `deal`. */
export function shapeProduct(doc, adminIds) {
	const p = typeof doc.toObject === "function" ? doc.toObject() : doc;
	const origin = productOrigin(doc, { adminIds, sellerId: rawSellerId(doc) });
	return {
		...p,
		seller: {
			firstName: p.seller?.firstName,
			lastName: p.seller?.lastName,
			profileImage: p.seller?.profileImage,
			address: p.seller?.addresses?.[0],
		},
		charity: {
			charityName: p.charity?.charityName,
			charityID: p.charity?.charityID,
			storefrontId: p.charity?.storefrontId,
			profileImage: p.charity?.profileImage,
			address: p.charity?.addresses?.[0],
		},
		origin,
		deal: dealInfo(p),
		market: p.market || "US",
		currency: p.currency || MARKET_CURRENCY[p.market] || "USD",
	};
}
