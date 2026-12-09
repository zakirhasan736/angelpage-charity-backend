import mongoose from "mongoose";
import Campaign from "../../models/Campaign.model.js";
import { activeCampaigns, ensureCampaignSeed, processCampaignAnnouncements } from "../../services/campaigns.service.js";
import { announceCampaign } from "../../services/priceAlerts.service.js";
import { searchProducts } from "../../services/productSearch.service.js";
import { requestMarket } from "../../utils/productMarket.js";

const PUBLIC_FIELDS =
	"key name kind markets eventDate startsAt endsAt headline blurb greeting dateNote keywords categories theme";
const pick = c => {
	const out = {};
	for (const f of PUBLIC_FIELDS.split(" ")) out[f] = c[f];
	return out;
};

/** GET /campaigns/active?market=US */
export const getActive = async (req, res) => {
	try {
		const { live, upcoming } = await activeCampaigns(String(req.query.market || "").toUpperCase());
		res.set("Cache-Control", "public, max-age=300");
		res.json({ live: live.map(pick), upcoming: upcoming.map(pick) });
	} catch (err) {
		res.status(500).json({ message: "Could not load campaigns." });
	}
};

/** Products for a campaign: keyword matches first, deals ahead, topped up from its categories. */
async function campaignProducts(c, { origin, sort, limit = 48, market } = {}) {
	const byWords = await searchProducts({ terms: c.keywords, origin, market, sort: sort || "deals", limit, count: false });
	let products = byWords.products;
	if (products.length < limit && c.categories?.length) {
		const seen = new Set(products.map(p => String(p._id)));
		for (const category of c.categories) {
			if (products.length >= limit) break;
			const more = await searchProducts({ category, origin, market, sort: sort || "deals", limit: 12, count: false });
			for (const p of more.products) {
				if (!seen.has(String(p._id))) {
					seen.add(String(p._id));
					products.push(p);
				}
			}
		}
	}
	return products.slice(0, limit);
}

/** GET /campaigns/:key?origin=&sort=&limit= */
export const getCampaign = async (req, res) => {
	try {
		await ensureCampaignSeed();
		const c = await Campaign.findOne({ key: String(req.params.key).toLowerCase(), active: true }).lean();
		if (!c) return res.status(404).json({ message: "Campaign not found." });
		const products = await campaignProducts(c, {
			origin: req.query.origin,
			market: requestMarket(req),
			sort: req.query.sort,
			limit: Math.min(96, Number(req.query.limit) || 48),
		});
		res.json({ campaign: pick(c), products });
	} catch (err) {
		res.status(500).json({ message: "Could not load this campaign." });
	}
};

// ── admin ──────────────────────────────────────────────────────────────
const EDITABLE = [
	"name", "kind", "markets", "eventDate", "startsAt", "endsAt", "headline", "blurb", "greeting",
	"pushMessage", "dateNote", "keywords", "categories", "theme", "active",
];
const clean = body => {
	const out = {};
	for (const f of EDITABLE) if (body[f] !== undefined) out[f] = body[f];
	for (const f of ["keywords", "categories"]) {
		if (typeof out[f] === "string") out[f] = out[f].split(",").map(s => s.trim()).filter(Boolean);
	}
	return out;
};

export const adminList = async (req, res) => {
	await ensureCampaignSeed({ force: req.query.refresh === "1" });
	const campaigns = await Campaign.find({}).sort({ startsAt: 1 }).lean();
	res.json({ campaigns });
};

export const adminCreate = async (req, res) => {
	try {
		const body = clean(req.body || {});
		const key = String(req.body.key || body.name || "")
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-|-$/g, "");
		if (!key || !body.name || !body.eventDate) return res.status(400).json({ message: "Name and event date are required." });
		const eventDate = new Date(body.eventDate);
		const campaign = await Campaign.create({
			startsAt: new Date(eventDate.getTime() - 10 * 864e5),
			endsAt: new Date(eventDate.getTime() + 864e5),
			...body,
			key,
			builtIn: false,
		});
		res.status(201).json({ campaign });
	} catch (err) {
		res.status(400).json({ message: err.code === 11000 ? "A campaign with that key exists." : err.message });
	}
};

export const adminUpdate = async (req, res) => {
	if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid id." });
	const campaign = await Campaign.findByIdAndUpdate(req.params.id, { $set: clean(req.body || {}) }, { new: true, runValidators: true });
	if (!campaign) return res.status(404).json({ message: "Not found." });
	res.json({ campaign });
};

export const adminDelete = async (req, res) => {
	if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid id." });
	const c = await Campaign.findById(req.params.id);
	if (!c) return res.status(404).json({ message: "Not found." });
	// built-ins come back on the next seed if deleted, so switch them off instead
	if (c.builtIn) {
		c.active = false;
		await c.save();
	} else {
		await c.deleteOne();
	}
	res.json({ success: true });
};

/** POST /campaigns/admin/:id/announce: push this campaign to deal-alert subscribers now. */
export const adminAnnounce = async (req, res) => {
	if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid id." });
	const c = await Campaign.findById(req.params.id);
	if (!c) return res.status(404).json({ message: "Not found." });
	const sent = await announceCampaign(c);
	c.announcedAt = new Date();
	await c.save();
	res.json({ success: true, sent });
};

/** For a Vercel cron or uptime pinger: GET /campaigns/cron?secret= */
export const cronTick = async (req, res) => {
	const secret = process.env.CRON_SECRET;
	const given = req.get("authorization")?.replace(/^Bearer\s+/i, "") || req.query.secret;
	if (!secret || given !== secret) return res.status(401).json({ message: "Unauthorized" });
	await processCampaignAnnouncements();
	res.json({ ok: true });
};
