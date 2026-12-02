/**
 * Sample content so the site never looks empty:
 *   - 66 products, 6 in each of the 11 shop categories
 *   - 40 events, 4 in each of 10 topics (appeals, votes, live sessions, in-person days)
 *   - 9 reels
 *
 *   npm run seed:demo            add or refresh the samples
 *   npm run seed:demo -- --remove  delete every sample (and nothing else)
 *
 * Everything is flagged `isDemo: true`:
 *   - the site shows a "Sample" label on it
 *   - sample products can't be added to a basket
 *   - sample events can't take donations
 * Samples are posted as Angelpage (the first admin), never in a real
 * charity's name. Images and videos are served by the frontend from
 * /public/demo (see scripts/demo in the frontend repo).
 *
 * Upserts by slug, so running it again only refreshes the samples. Event
 * dates are relative to the moment you run it, so re-run to keep them fresh.
 */
const path = require("path");
const fs = require("fs");
const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config();

const DIR = path.join(__dirname, "seed", "demo");
const read = name => JSON.parse(fs.readFileSync(path.join(DIR, name), "utf8"));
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

async function main() {
	const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
	if (!uri) {
		console.error("Missing MONGODB_URI / MONGO_URI");
		process.exit(1);
	}
	await mongoose.connect(uri);
	try {
		if (process.argv.includes("--remove")) {
			await removeAll();
			return;
		}
		const admin = await col("admins").findOne({}, { projection: { _id: 1 } });
		if (!admin) {
			console.error("No admin account found. Create an admin first, then run this again.");
			process.exitCode = 1;
			return;
		}
		const now = Date.now();
		const p = await seedProducts(now);
		const e = await seedEvents(now, admin);
		const r = await seedReels(now, admin);
		const fmt = t => `${t.created} new, ${t.updated} refreshed`;
		console.log(`Products: ${fmt(p)}\nEvents:   ${fmt(e)}\nReels:    ${fmt(r)}`);
		console.log("Remove them any time with: npm run seed:demo -- --remove");
	} finally {
		await mongoose.disconnect();
	}
}

if (require.main === module) {
	main().catch(err => {
		console.error(err);
		process.exit(1);
	});
}

module.exports = { main, removeAll };
