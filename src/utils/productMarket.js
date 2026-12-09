/**
 * Regional catalogues. Each product belongs to one market and is priced in
 * that market's currency:
 *
 *   US  United States   USD   (default, and for every other country)
 *   GB  United Kingdom  GBP
 *   CA  Canada          CAD
 *
 * Shoppers see the products of the market they picked (cookie on the site,
 * `?market=` on API calls). Checkout already charges in the shipping
 * country's currency, so a UK shopper buying a UK item pays the listed £.
 */
import mongoose from "mongoose";
import { currencyForCountry } from "./ukValidation.js";

export const MARKETS = ["US", "GB", "CA"];
export const MARKET_CURRENCY = { US: "USD", GB: "GBP", CA: "CAD" };
const CURRENCY_MARKET = { USD: "US", GBP: "GB", CAD: "CA" };

/** "US" | "GB" | "CA" from anything people send (UK, gb, United Kingdom, CA, canada…), else null. */
export function normalizeMarket(raw) {
	const v = String(raw || "").trim().toUpperCase();
	if (!v) return null;
	if (v === "UK" || v === "GB") return "GB";
	if (v === "US" || v === "USA") return "US";
	if (v === "CA") return "CA";
	const c = currencyForCountry(raw);
	if (c === "gbp") return "GB";
	if (c === "cad") return "CA";
	if (/united states|america/i.test(String(raw))) return "US";
	return null;
}

/** The market a store link points at: amazon.co.uk → GB, ebay.ca → CA, amazon.com → US. */
export function marketFromUrl(url) {
	let host = "";
	try {
		host = new URL(url).hostname.toLowerCase();
	} catch {
		return null;
	}
	if (/\.(co\.)?uk$/.test(host)) return "GB";
	if (/\.ca$/.test(host)) return "CA";
	if (/(^|\.)(amazon|ebay)\.com$/.test(host) || /\.us$/.test(host)) return "US";
	return null;
}

const countryOf = async (Model, id) => {
	if (!id) return null;
	try {
		const doc = await Model.findById(id).select("country addresses").lean();
		return doc?.country || doc?.addresses?.[0]?.country || null;
	} catch {
		return null;
	}
};

/** Work out a product's market: feed currency, store link, then the seller's or charity's country. */
export async function resolveProductMarket(p) {
	// a feed's own currency wins: the price is in it
	if (p.currency && CURRENCY_MARKET[String(p.currency).toUpperCase()]) return CURRENCY_MARKET[String(p.currency).toUpperCase()];
	const fromUrl = marketFromUrl(p.affiliateUrl || p.ebayAffiliateUrl || p.externalProductUrl || "");
	if (fromUrl) return fromUrl;
	const models = mongoose.models;
	const sellerId = p.seller?._id || p.seller;
	const charityId = p.charity?._id || p.charity;
	const country =
		(models.User && (await countryOf(models.User, sellerId))) ||
		(models.Charity && (await countryOf(models.Charity, sellerId))) ||
		(models.Charity && (await countryOf(models.Charity, charityId)));
	return normalizeMarket(country) || "US";
}

/** Mongo filter for a market; items saved before markets existed count as US. */
export function marketFilter(market) {
	const m = normalizeMarket(market);
	if (!m) return null;
	if (m === "US") return { $or: [{ market: "US" }, { market: { $exists: false } }, { market: null }] };
	return { market: m };
}

/** Market a request asked for (?market= or X-Market header); null = no filter. */
export const requestMarket = req => normalizeMarket(req?.query?.market || req?.get?.("x-market"));

/**
 * Give older products a market + currency. Runs in batches at start-up and from
 * the admin endpoint; uses updateOne so save hooks (price alerts) don't fire.
 */
export async function backfillProductMarkets({ limit = 5000 } = {}) {
	const Product = mongoose.models.Product;
	if (!Product) return { updated: 0 };
	const docs = await Product.find({ $or: [{ market: { $exists: false } }, { market: null }] })
		.select("affiliateUrl ebayAffiliateUrl externalProductUrl currency seller charity")
		.limit(limit)
		.lean();
	let updated = 0;
	for (const d of docs) {
		const market = await resolveProductMarket(d);
		await Product.updateOne({ _id: d._id }, { $set: { market, currency: MARKET_CURRENCY[market] } });
		updated += 1;
	}
	return { updated, remaining: docs.length === limit };
}
