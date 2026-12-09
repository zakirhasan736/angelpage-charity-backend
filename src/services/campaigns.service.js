import Campaign from "../models/Campaign.model.js";
import { rollingCalendar } from "../constants/campaignCalendar.js";
import { announceCampaign } from "./priceAlerts.service.js";

let seededAt = 0;
/**
 * Insert this year's and next year's built-in campaigns that are missing.
 * Runs at most once a day per server, so new years appear on their own;
 * existing campaigns (and admin edits to them) are never overwritten.
 */
export async function ensureCampaignSeed({ force = false } = {}) {
	if (!force && Date.now() - seededAt < 24 * 60 * 60 * 1000) return;
	const ops = rollingCalendar().map(c => ({
		updateOne: { filter: { key: c.key }, update: { $setOnInsert: c }, upsert: true },
	}));
	if (ops.length) await Campaign.bulkWrite(ops, { ordered: false });
	seededAt = Date.now();
}

const marketFilter = market =>
	market && ["US", "CA", "GB"].includes(market)
		? { $or: [{ markets: { $size: 0 } }, { markets: market }] }
		: {};

/** Live campaigns for a market (most specific first) plus the next few coming up. */
export async function activeCampaigns(market, now = new Date()) {
	await ensureCampaignSeed();
	const base = { active: true, ...marketFilter(market) };
	const [live, upcoming] = await Promise.all([
		Campaign.find({ ...base, startsAt: { $lte: now }, endsAt: { $gte: now } }).sort({ eventDate: 1 }).lean(),
		Campaign.find({ ...base, startsAt: { $gt: now } }).sort({ startsAt: 1 }).limit(6).lean(),
	]);
	// shopping for the nearest event first, market-only campaigns ahead of global ones on ties
	live.sort((a, b) => {
		const d = new Date(a.eventDate) - new Date(b.eventDate);
		if (d) return d;
		return (b.markets?.length ? 1 : 0) - (a.markets?.length ? 1 : 0);
	});
	return { live, upcoming };
}

/** Hourly: announce campaigns that started in the last two days to deal-alert subscribers. */
export async function processCampaignAnnouncements(now = new Date()) {
	await ensureCampaignSeed();
	const due = await Campaign.find({
		active: true,
		announcedAt: { $exists: false },
		startsAt: { $lte: now, $gte: new Date(now.getTime() - 2 * 864e5) },
	});
	for (const c of due) {
		const sent = await announceCampaign(c).catch(() => 0);
		c.announcedAt = new Date();
		await c.save();
		console.log(`[campaigns] announced ${c.key} to ${sent} subscribers`);
	}
}

export function startCampaignJob() {
	if (process.env.CAMPAIGN_JOB_DISABLED === "true") return;
	const run = () => processCampaignAnnouncements().catch(err => console.error("[campaigns]", err.message));
	setTimeout(run, 60 * 1000);
	setInterval(run, 60 * 60 * 1000);
}
