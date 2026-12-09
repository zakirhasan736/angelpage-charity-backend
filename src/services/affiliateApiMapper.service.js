import axios from "axios";
import { cleanPublicUrl, publicOnlyLookup } from "../utils/safeOutboundUrl.js";

export function getByPath(obj, path) {
	if (!path) return obj;
	return String(path)
		.split(".")
		.reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

export function mapAffiliateApiResponse(raw, mapping = {}, itemsPath = "products") {
	const defaults = {
		title: "title",
		price: "price",
		image: "image",
		description: "description",
		url: "url",
		id: "id",
		...mapping,
	};

	let items = getByPath(raw, itemsPath);
	if (!Array.isArray(items)) {
		if (Array.isArray(raw)) items = raw;
		else if (raw?.items) items = raw.items;
		else if (raw?.data && Array.isArray(raw.data)) items = raw.data;
		else items = [];
	}

	return items
		.map((item) => {
			const title =
				getByPath(item, defaults.title) || item.name || item.product_title;
			const priceRaw =
				getByPath(item, defaults.price) ??
				item.price?.value ??
				item.variants?.[0]?.price;
			const price = parseFloat(String(priceRaw).replace(/[^\d.]/g, ""));
			const image =
				getByPath(item, defaults.image) ||
				item.image?.url ||
				item.images?.[0]?.src ||
				item.thumbnailImages?.[0]?.imageUrl;
			const url =
				getByPath(item, defaults.url) ||
				item.itemWebUrl ||
				item.permalink ||
				item.link;
			const id =
				getByPath(item, defaults.id) ||
				item.itemId ||
				item.legacyItemId ||
				item.sku;
			const description =
				getByPath(item, defaults.description) ||
				item.body_html ||
				item.short_description ||
				"";

			if (!title || !price || Number.isNaN(price)) return null;
			// the store's "was" / list price, when the feed has one (shown as a deal)
			const wasRaw =
				getByPath(item, defaults.compareAtPrice || "compareAtPrice") ??
				item.compare_at_price ??
				item.variants?.[0]?.compare_at_price ??
				item.regular_price ??
				item.original_price ??
				item.list_price ??
				item.was_price ??
				item.marketingPrice?.originalPrice?.value;
			const was = parseFloat(String(wasRaw ?? "").replace(/[^\d.]/g, ""));
			const link = cleanPublicUrl(url);
			if (!link) return null; // without a working partner link it can't be bought
			const img = cleanPublicUrl(image);

			return {
				externalId: String(id || title),
				name: String(title).slice(0, 200),
				price,
				compareAtPrice: was > price ? was : undefined,
				images: img ? [img] : [],
				additionalInfo: String(description).replace(/<[^>]+>/g, " ").slice(0, 500),
				affiliateUrl: link,
				category: item.category || item.product_type || "",
			};
		})
		.filter(Boolean);
}

export async function fetchAffiliateApi({ apiUrl, apiKey, headers = {} }) {
	const url = cleanPublicUrl(apiUrl);
	if (!url) {
		throw new Error("Enter a public http(s) API address.");
	}
	const config = {
		method: "GET",
		url,
		timeout: 25000,
		maxRedirects: 3,
		maxContentLength: 15 * 1024 * 1024,
		// never connect to private/internal addresses, also after a redirect
		lookup: publicOnlyLookup,
		headers: { Accept: "application/json", ...headers },
	};
	if (apiKey) {
		config.headers.Authorization = `Bearer ${apiKey}`;
		config.headers["X-API-Key"] = apiKey;
	}
	const res = await axios(config);
	return res.data;
}

export function appendAffiliateTracking(url, affiliateId) {
	if (!url || !affiliateId) return url;
	try {
		const u = new URL(url);
		u.searchParams.set("affiliate_id", affiliateId);
		u.searchParams.set("utm_source", "angelpage");
		u.searchParams.set("utm_medium", "affiliate");
		return u.toString();
	} catch {
		return url;
	}
}
