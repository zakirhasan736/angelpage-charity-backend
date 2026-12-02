/**
 * Sample content (products, events, reels), shared by the CLI (src/seedDemo.js)
 * and the server's automatic sync on start (see ensureDemoContent below).
 * Everything is flagged isDemo: true and upserted by slug.
 */
const crypto = require("crypto");
const mongoose = require("mongoose");

// required (not read from disk) so the JSON ships with the compiled build
const DATA = {
	products: require("../seed/demo/demo-products.json"),
	events: require("../seed/demo/demo-events.json"),
	reels: require("../seed/demo/demo-reels.json"),
};
const read = name => DATA[name.replace(/^demo-|\.json$/g, "")];
const col = name => mongoose.connection.collection(name);
const DAY = 24 * 60 * 60 * 1000;
const AUTHOR = "Angelpage team";
const AVATAR = "/images/favicon.png";
// charity keeps 90% of a sample sale; matches the default split
const CHARITY_SHARE = 0.9;

async function removeAll() {
	const [p, e, g] = await Promise.all([
		col("products").deleteMany({ isDemo: true }),
		col("communityevents").deleteMany({ isDemo: true }),
		col("galleryitems").deleteMany({ isDemo: true }),
	]);
	console.log(`Removed ${p.deletedCount} products, ${e.deletedCount} events, ${g.deletedCount} reels.`);
}

async function upsert(collection, doc) {
	const now = new Date();
	const { createdAt, ...rest } = doc;
	const res = await col(collection).updateOne(
		{ slug: doc.slug },
		{ $set: { ...rest, updatedAt: now }, $setOnInsert: { createdAt: createdAt || now } },
		{ upsert: true },
	);
	return res.upsertedCount ? "created" : "updated";
}

async function seedProducts(now) {
	const items = read("demo-products.json");
	const tally = { created: 0, updated: 0 };
	for (const [i, p] of items.entries()) {
		const price = Number(p.price);
		const r = await upsert("products", {
			slug: p.slug,
			name: p.name,
			brand: p.brand,
			category: p.category,
			subcategory: p.subcategory,
			condition: p.condition,
			size: p.size,
			material: p.material,
			color: p.color,
			additionalInfo: p.description,
			price,
			charityProfit: Math.round(price * CHARITY_SHARE * 100) / 100,
			sellerSharePercent: 0,
			sellerProfit: 0,
			selectedCharityName: "",
			fulfillmentType: "uk_shipping",
			sellAreas: [],
			images: p.images.map((url, k) => ({ url, altText: k === 0 ? p.name : `${p.name}, close-up` })),
			videos: [],
			quantity: 1,
			stockRemaining: 1,
			status: "LIVE",
			isArchived: false,
			checkoutMode: "stripe",
			// two per category on the homepage "promoted" rails
			isPromoted: i % 6 < 2,
			socialPosting: { facebook: false, instagram: false, tiktok: false, linkedin: false, twitter: false },
			isDemo: true,
			// newest first across categories, spread over the last three weeks
			createdAt: new Date(now - ((i * 7) % 66) * 7.5 * 60 * 60 * 1000),
		});
		tally[r] += 1;
	}
	return tally;
}

async function seedEvents(now, admin) {
	const items = read("demo-events.json");
	const tally = { created: 0, updated: 0 };
	for (const e of items) {
		const doc = {
			slug: e.slug,
			title: e.title,
			excerpt: e.excerpt,
			// the event page renders HTML; one <p> per paragraph
			description: e.body.split("\n\n").map(t => `<p>${t}</p>`).join(""),
			eventType: e.eventType,
			category: e.topic,
			coverImage: e.coverImage,
			startAt: new Date(now + e.start * DAY),
			endAt: new Date(now + e.end * DAY),
			donationGoal: e.goal || 0,
			donationRaised: e.raised || 0,
			donationUrl: "",
			liveStreamUrl: e.live || "",
			fundAllocations: (e.funds || []).map(([label, percent], k) => ({ id: `fund-${k + 1}`, label, description: "", percent })),
			pollQuestion: e.poll ? e.poll[0] : "",
			pollOptions: e.poll ? e.poll[1].map(([text, votes]) => ({ text, votes })) : [],
			status: "published",
			featuredOnHomepage: Boolean(e.featured),
			authorId: admin._id,
			authorRole: "ADMIN",
			authorName: AUTHOR,
			isDemo: true,
		};
		tally[await upsert("communityevents", doc)] += 1;
	}
	return tally;
}

async function seedReels(now, admin) {
	const items = read("demo-reels.json");
	const tally = { created: 0, updated: 0 };
	for (const [i, r] of items.entries()) {
		const publishedAt = new Date(now - i * 0.8 * DAY);
		const doc = {
			slug: r.slug,
			title: r.title,
			caption: r.caption,
			kind: "reel",
			media: {
				url: r.url,
				publicId: "",
				mediaType: "reel",
				mimeType: "video/mp4",
				thumbnailUrl: r.thumbnailUrl,
				durationSec: r.durationSec,
				altText: r.title,
				source: "upload",
				externalId: "",
				embedUrl: "",
				permalink: "",
			},
			tags: r.tags,
			authorId: admin._id,
			authorRole: "ADMIN",
			authorName: AUTHOR,
			authorAvatar: AVATAR,
			status: "published",
			publishedAt,
			featured: i < 3,
			viewCount: 120 + ((i * 137) % 900),
			// samples are never posted to anyone's social accounts
			crossPost: { tiktok: false, instagram: false, youtube: false, facebook: false },
			socialPosting: { facebook: false, instagram: false, tiktok: false, twitter: false, autoPostOnPublish: false },
			isDemo: true,
			createdAt: publishedAt,
		};
		tally[await upsert("galleryitems", doc)] += 1;
	}
	return tally;
}


/** Upserts the chosen kinds of sample content. Needs an admin to post as. */
async function syncDemo({ products = true, events = true, reels = true } = {}) {
	const admin = await col("admins").findOne({}, { projection: { _id: 1 } });
	if (!admin) return { skipped: "no admin account" };
	const now = Date.now();
	const out = {};
	if (products) out.products = await seedProducts(now);
	if (events) out.events = await seedEvents(now, admin);
	if (reels) out.reels = await seedReels(now, admin);
	return out;
}

const WEEK = 7 * DAY;

/**
 * Called once when the server connects to MongoDB. Keeps the sample content
 * in the database without anyone running a command:
 *   - syncs when the sample data in this build changes (new events, edits)
 *   - refreshes weekly, so sample event dates stay in the future
 * DEMO_CONTENT controls what is synced:
 *   "events,reels" (default) | "all" (also the 66 sample products) | "off"
 */
async function ensureDemoContent(setting = process.env.DEMO_CONTENT) {
	const value = String(setting || "events,reels").toLowerCase().trim();
	if (value === "off" || value === "false" || value === "0") return { skipped: "DEMO_CONTENT=off" };
	const all = value === "all";
	const kinds = { products: all || value.includes("products"), events: all || value.includes("events"), reels: all || value.includes("reels") };
	const version = crypto
		.createHash("sha1")
		.update(JSON.stringify({ kinds, d: Object.keys(kinds).filter(k => kinds[k]).map(k => DATA[k]) }))
		.digest("hex");
	const meta = col("appmeta");
	const current = await meta.findOne({ _id: "demo-content" });
	const fresh = current && current.version === version && Date.now() - new Date(current.syncedAt).getTime() < WEEK;
	if (fresh) return { skipped: "up to date" };
	const result = await syncDemo(kinds);
	if (!result.skipped) {
		await meta.updateOne({ _id: "demo-content" }, { $set: { version, syncedAt: new Date(), kinds } }, { upsert: true });
	}
	return result;
}

module.exports = { syncDemo, removeAll, ensureDemoContent, DATA };
