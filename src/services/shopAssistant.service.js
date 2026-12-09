/**
 * Angelpage shopping assistant.
 *
 * Two short model calls around a real catalogue search:
 *   1. plan:   read the conversation, decide intent + search terms + filters
 *   2. search: our own product search (never invented products)
 *   3. answer: a short reply grounded only in what the search returned
 *
 * It helps people find items and deals, compare alternatives (price, who sells
 * it, condition, deal), and explains basket, checkout, payment and delivery.
 * It never takes payment details: card data only goes into the Stripe form.
 */
import Product from "../models/Product.model";
import { callChat, isAiConfigured } from "./openai.service.js";
import { searchProducts, shapeProduct } from "./productSearch.service.js";
import { adminIdSet, ORIGINS } from "../utils/productOrigin.js";
import { resolveProductLookup } from "../utils/productSlug.js";
import { CHARITY_SHARE_PERCENT, ESCROW_HOLD_DAYS } from "../constants/platformPolicy.js";
import { activeCampaigns } from "./campaigns.service.js";
import { MARKET_CURRENCY, normalizeMarket } from "../utils/productMarket.js";

const INTENTS = ["search", "deals", "compare", "alternatives", "checkout_help", "order_help", "price_alert", "campaign", "general"];
const CATEGORIES = ["women", "men", "children", "clothing", "shoes", "bags", "accessories", "jewellery", "homeware", "electronics"];
const MAX_PRODUCTS = 6;

export const POLICY_FACTS = `Facts about Angelpage (use these, never invent other policies):
- Angelpage is an online marketplace for new and pre-loved fashion, bags, homeware and electronics.
- Every item says who sells it. Items "sold on Angelpage" come from independent sellers, charity shops (their storefronts) or the Angelpage team. Items from partner stores (Amazon, eBay or a seller's own online store) are bought on that store's website.
- Items sold on Angelpage: add to basket, pay on Angelpage with secure Stripe checkout (cards, Apple Pay, Google Pay where shown). Payment is held until the order is delivered and released to the seller after delivery (automatically after ${ESCROW_HOLD_DAYS} days if nothing is reported). Up to ${CHARITY_SHARE_PERCENT}% of the price goes to the charity shown on the item.
- Partner-store items: the "Buy on <store>" button opens the store in a new tab; you pay there and the store's price, stock, delivery and returns apply. They cannot go in the Angelpage basket. Angelpage may earn a commission at no extra cost. Never say that buying a partner item supports charity.
- Angelpage ships to the United States, Canada and the United Kingdom; delivery times are on each product page.
- Price alerts: on a product page, tap "Alert me" (sign-in needed) to get a notification when the price drops or it is back in stock. Deal alerts for seasonal offers can be switched on in the account.
- Questions about a specific order: Account > Orders, or the contact page.
- Never ask for or accept card numbers, CVV, passwords or one-time codes in chat. Payment details go only into the Stripe payment form at checkout.`;

const clip = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

/** Card-number-looking digits (13-19, passes Luhn). */
export function looksLikeCardNumber(text) {
	const runs = String(text || "").match(/(?:\d[ -]?){13,19}/g) || [];
	return runs.some(r => {
		const digits = r.replace(/\D/g, "");
		if (digits.length < 13 || digits.length > 19) return false;
		let sum = 0;
		let alt = false;
		for (let i = digits.length - 1; i >= 0; i--) {
			let d = Number(digits[i]);
			if (alt) {
				d *= 2;
				if (d > 9) d -= 9;
			}
			sum += d;
			alt = !alt;
		}
		return sum % 10 === 0;
	});
}

function cleanMessages(raw) {
	return (Array.isArray(raw) ? raw : [])
		.filter(m => m && (m.role === "user" || m.role === "assistant") && m.content)
		.slice(-10)
		.map(m => ({ role: m.role, content: clip(m.content, 1200) }));
}

/** A compact line per product for the model: only facts we hold. */
function productLine(p, i) {
	const bits = [
		`#${i + 1} id=${p._id}`,
		`"${clip(p.name, 80)}"`,
		p.brand ? `brand ${clip(p.brand, 30)}` : "",
		`${Number(p.price).toFixed(2)} ${p.currency || "USD"}`,
		p.deal ? `${p.deal.percentOff}% off (was ${Number(p.deal.wasPrice).toFixed(2)} ${p.currency || "USD"})` : "",
		p.condition ? `condition ${clip(p.condition, 20)}` : "",
		p.origin?.partner ? `sold by ${p.origin.label} (buy on their site)` : `sold on Angelpage by ${p.origin?.label || "a seller"}`,
		!p.origin?.partner && p.charityProfit > 0 ? `${Number(p.charityProfit).toFixed(2)} ${p.currency || "USD"} to charity` : "",
		p.category ? `category ${p.category}` : "",
	];
	return bits.filter(Boolean).join(", ");
}

async function loadProduct(id) {
	if (!id) return null;
	const doc = await Product.findOne(resolveProductLookup(String(id)))
		.populate("seller", "firstName lastName profileImage addresses charityName")
		.populate("charity", "charityName charityID storefrontId profileImage addresses");
	if (!doc) return null;
	return shapeProduct(doc, await adminIdSet());
}

/** Same category, similar price, cheapest and best deals first. */
async function findAlternatives(anchor, filters = {}, market) {
	const price = Number(anchor.price) || 0;
	const res = await searchProducts({ market,
		category: anchor.category,
		terms: [anchor.subcategory, anchor.brand].filter(Boolean),
		minPrice: price ? Math.floor(price * 0.4) : undefined,
		maxPrice: filters.maxPrice || (price ? Math.ceil(price * 1.6) : undefined),
		origin: filters.origin,
		excludeIds: [anchor._id],
		sort: "price_asc",
		limit: 12,
		count: false,
	});
	let list = res.products;
	if (list.length < 3) {
		const wider = await searchProducts({ market,
			category: anchor.category,
			excludeIds: [anchor._id, ...list.map(p => p._id)],
			sort: "price_asc",
			limit: 8,
			count: false,
		});
		list = list.concat(wider.products);
	}
	return list.slice(0, MAX_PRODUCTS);
}

function comparisonOf(anchor, alts) {
	const rows = [anchor, ...alts.slice(0, 3)].map(p => ({
		id: String(p._id),
		slug: p.slug,
		name: p.name,
		image: p.images?.[0]?.url || null,
		price: Number(p.price) || 0,
		currency: p.currency || "USD",
		wasPrice: p.deal?.wasPrice || null,
		percentOff: p.deal?.percentOff || 0,
		condition: p.condition || "",
		soldBy: p.origin?.label || "",
		origin: p.origin?.type || "",
		checkout: p.origin?.partner ? `On ${p.origin.label}` : "Angelpage checkout",
		toCharity: !p.origin?.partner && p.charityProfit > 0 ? Number(p.charityProfit) : 0,
		isAnchor: String(p._id) === String(anchor._id),
	}));
	const priced = rows.filter(r => r.price > 0);
	const cheapest = priced.reduce((a, b) => (b.price < a.price ? b : a), priced[0]);
	const bestDeal = rows.reduce((a, b) => (b.percentOff > a.percentOff ? b : a), rows[0]);
	return {
		anchorId: String(anchor._id),
		rows,
		picks: {
			lowestPrice: cheapest?.id || null,
			biggestDiscount: bestDeal?.percentOff ? bestDeal.id : null,
			savings: cheapest && rows[0] && rows[0].price > cheapest.price ? +(rows[0].price - cheapest.price).toFixed(2) : 0,
		},
	};
}

function sanitizeFilters(f = {}) {
	const out = {};
	const cat = String(f.category || "").toLowerCase().trim();
	if (CATEGORIES.includes(cat)) out.category = cat;
	const max = Number(f.maxPrice);
	const min = Number(f.minPrice);
	if (max > 0) out.maxPrice = max;
	if (min > 0) out.minPrice = min;
	const origin = String(f.origin || "")
		.toLowerCase()
		.split(",")
		.map(s => s.trim())
		.filter(o => ORIGINS.includes(o))
		.join(",");
	if (origin) out.origin = origin;
	if (f.condition) out.condition = clip(f.condition, 30);
	return out;
}

/** Without an AI key: plain search on the last message so the widget still works. */
async function fallback(messages, context) {
	const market = normalizeMarket(context.market) || "US";
	const last = messages.filter(m => m.role === "user").pop()?.content || "";
	const lower = last.toLowerCase();
	if (/checkout|pay|payment|card|refund|return|deliver|shipping/.test(lower)) {
		return {
			intent: "checkout_help",
			reply:
				"Items sold on Angelpage go in your basket and you pay with secure Stripe checkout; your payment is held until the order arrives. Partner-store items (Amazon, eBay and others) are bought on that store’s site. Never share card details in chat.",
			products: [],
			followUps: ["Show me today’s deals", "How do price alerts work?"],
		};
	}
	const wantsDeals = /deal|sale|discount|cheap|offer/.test(lower);
	const res = await searchProducts({ market, q: last, deals: wantsDeals, sort: wantsDeals ? "deals" : "newest", limit: MAX_PRODUCTS, count: false });
	return {
		intent: wantsDeals ? "deals" : "search",
		reply: res.products.length ? "Here’s what I found:" : "I couldn’t find a match. Try different words, a brand or a category.",
		products: res.products,
		followUps: ["Show me today’s deals", "Gifts under $50"],
		context,
	};
}

export async function shopAssistant({ messages: rawMessages, context = {} }) {
	const messages = cleanMessages(rawMessages);
	const last = messages.filter(m => m.role === "user").pop()?.content || "";
	if (!last) return { intent: "general", reply: "Hi! What are you shopping for today?", products: [], followUps: STARTERS };

	if (looksLikeCardNumber(last)) {
		return {
			intent: "checkout_help",
			reply:
				"Please don’t share card details here. I can’t take payments, and you should only enter your card in the secure payment form at checkout. Want me to walk you through checkout instead?",
			products: [],
			followUps: ["How does checkout work?", "Is my payment protected?"],
			safety: "card_number_blocked",
		};
	}

	const market = normalizeMarket(context.market) || "US";
	const anchor = await loadProduct(context.productId).catch(() => null);
	if (!isAiConfigured()) return fallback(messages, context);

	const campaigns = await activeCampaigns(market).catch(() => ({ live: [], upcoming: [] }));
	const cart = (Array.isArray(context.cart) ? context.cart : [])
		.slice(0, 10)
		.map(i => `${clip(i.name, 60)} $${Number(i.price || 0).toFixed(2)}`)
		.join("; ");
	const convo = messages.map(m => `${m.role === "user" ? "Shopper" : "Assistant"}: ${m.content}`).join("\n");

	// 1. plan
	let plan = {};
	try {
		plan = await callChat({
			prompt: `You are the shopping assistant on Angelpage. Decide how to help with the shopper's latest message.
${POLICY_FACTS}

Page: ${clip(context.page || "unknown", 20)}. Market: ${market} (prices in ${MARKET_CURRENCY[market]}; only items for this market are shown).
${anchor ? `Product on screen: ${productLine(anchor, 0)}` : ""}
${cart ? `Basket: ${cart}` : ""}
${campaigns.live.length ? `Running now: ${campaigns.live.map(c => c.name).join(", ")}.` : ""}
${campaigns.upcoming.length ? `Coming up: ${campaigns.upcoming.slice(0, 3).map(c => `${c.name} (${new Date(c.eventDate).toDateString()})`).join(", ")}.` : ""}

Conversation:
${convo}

Return JSON only:
{
  "intent": "one of ${INTENTS.join(", ")}",
  "terms": ["2-8 product search words: item types, brands, synonyms, typo fixes; empty for help questions"],
  "filters": { "category": "one of ${CATEGORIES.join(", ")} or empty", "maxPrice": 0, "minPrice": 0, "origin": "comma list of amazon, ebay, store, charity, seller, angelpage or empty", "condition": "" },
  "wantsDeals": false,
  "useProductOnScreen": false,
  "reply": "for checkout_help, order_help, price_alert or general: the full helpful answer in 1-4 short sentences using only the facts above; otherwise empty",
  "followUps": ["2-3 short next questions the shopper might tap"]
}
Rules: "compare"/"alternatives" means compare or find cheaper/better options for the product on screen (set useProductOnScreen true) or for what they describe. "deals" means discounts, sales, offers, cheapest. "campaign" means a festival/holiday shop (Eid, Diwali, Christmas, Black Friday...), put its gift/outfit words in terms.`,
		});
	} catch (err) {
		console.error("[assistant] plan:", err.message);
		return fallback(messages, context);
	}

	const intent = INTENTS.includes(plan.intent) ? plan.intent : "search";
	const filters = sanitizeFilters(plan.filters);
	const terms = (Array.isArray(plan.terms) ? plan.terms : []).map(t => clip(t, 40)).filter(Boolean).slice(0, 8);
	const followUps = (Array.isArray(plan.followUps) ? plan.followUps : []).map(t => clip(t, 60)).filter(Boolean).slice(0, 3);

	// help questions: answer straight from the plan
	if (["checkout_help", "order_help", "price_alert", "general"].includes(intent) && plan.reply) {
		const actions = [];
		if (intent === "price_alert" && anchor) actions.push({ type: "price_alert", productId: String(anchor._id) });
		if (intent === "checkout_help" && context.page !== "checkout" && cart) actions.push({ type: "go", label: "Go to checkout", href: "/checkout" });
		if (intent === "order_help") actions.push({ type: "go", label: "My orders", href: "account:orders" });
		return { intent, reply: clip(plan.reply, 700), products: [], followUps, actions };
	}

	// 2. search
	let products = [];
	let comparison = null;
	const wantsDeals = Boolean(plan.wantsDeals) || intent === "deals";
	if ((intent === "compare" || intent === "alternatives") && (anchor || terms.length)) {
		let base = plan.useProductOnScreen !== false ? anchor : null;
		if (!base && terms.length) {
			const first = await searchProducts({ market, terms, ...filters, limit: 1, count: false });
			base = first.products[0] || null;
		}
		if (base) {
			const alts = await findAlternatives(base, filters, market);
			products = alts;
			comparison = comparisonOf(base, alts);
		}
	}
	if (!products.length) {
		const run = f =>
			searchProducts({ market,
				terms: terms.length ? terms : [last],
				...f,
				deals: wantsDeals,
				sort: wantsDeals ? "deals" : f.maxPrice ? "price_asc" : "newest",
				limit: MAX_PRODUCTS,
				count: false,
			});
		let res = await run(filters);
		if (!res.products.length && (filters.origin || filters.condition || filters.category)) {
			res = await run({ maxPrice: filters.maxPrice, minPrice: filters.minPrice });
		}
		if (!res.products.length && wantsDeals) {
			res = await searchProducts({ market, terms, ...filters, sort: "price_asc", limit: MAX_PRODUCTS, count: false });
		}
		products = res.products;
	}

	// 3. answer, grounded in what we found
	let reply = "";
	try {
		const out = await callChat({
			prompt: `You are Angelpage's shopping assistant. Write a short, warm reply (max 3 sentences, no lists, no markdown) to the shopper's latest message, using ONLY these search results and facts. Product cards are shown under your reply, so mention at most 2 items by name. Point out the best value or biggest discount when it helps. If results are empty, say so and suggest how to search differently. Never invent prices, discounts or stock. Never say partner-store purchases support charity.
${POLICY_FACTS}

Shopper's latest message: "${clip(last, 400)}"
${comparison ? `Comparing against: ${productLine(anchor || products[0], 0)}. Cheapest option saves $${comparison.picks.savings}.` : ""}
Results:
${products.map(productLine).join("\n") || "(none)"}

Return JSON: { "reply": "..." }`,
		});
		reply = clip(out.reply, 600);
	} catch (err) {
		console.error("[assistant] answer:", err.message);
	}
	if (!reply) reply = products.length ? "Here are some good matches:" : "I couldn’t find a match. Try a brand, a category or a price limit.";

	const actions = [];
	if (anchor && (intent === "compare" || intent === "alternatives" || intent === "deals")) {
		actions.push({ type: "price_alert", productId: String(anchor._id) });
	}
	if (wantsDeals) actions.push({ type: "go", label: "See all deals", href: "/deals" });
	if (intent === "campaign" && campaigns.live[0]) {
		actions.push({ type: "go", label: `${campaigns.live[0].name} shop`, href: `/deals/${campaigns.live[0].key}` });
	}

	return { intent, reply, products, comparison, followUps, actions };
}

export const STARTERS = ["Show me today’s best deals", "Gift ideas under $50", "Find a cheaper alternative", "How does checkout work?"];
