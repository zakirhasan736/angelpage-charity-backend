import mongoose, { Schema, Document } from "mongoose";

interface IProductImage {
	url: string;
	altText?: string;
}

export interface IProduct extends Document {
	name: string;
	slug?: string;
	additionalInfo: string;
	selectedCharityId: string;
	selectCharityName: string;
	price: number;
	/** regional catalogue this item belongs to, priced in its currency (US/USD, GB/GBP, CA/CAD) */
	market?: "US" | "GB" | "CA";
	demoOrigin?: { type?: "charity" | "seller"; label?: string };
	currency?: "USD" | "GBP" | "CAD";
	/** the store's "was"/list price, when a feed or seller gives one (deals) */
	compareAtPrice?: number;
	/** last price before the most recent cut, and when it was cut (price-drop deals + alerts) */
	previousPrice?: number;
	priceDroppedAt?: Date;
	charityProfit: number;
	sellerSharePercent?: number;
	sellerProfit?: number;
		fulfillmentType?: "uk_shipping" | "personal_delivery" | "self_collect" | "local_only";
	sellAreas?: string[];
	category: string;
	subcategory?: string;
	condition?: string;
	brand?: string;
	material?: string;
	color?: string;
	weight?: string;
	size?: string;
	dimensions?: {
		height?: string;
		width?: string;
		depth?: string;
	};
	selectedCharityName: string;
	images: IProductImage[];
	videos?: IProductImage[];
	quantity: number;
	stockRemaining: number;
	seller: mongoose.Types.ObjectId; // Reference to User
	charity?: mongoose.Types.ObjectId; // Optional reference to a charity
	status: "DRAFT" | "PENDING_REVIEW" | "LIVE" | "REMOVED";
	isArchived: boolean;
	ebayItemId?: string;
	ebayOfferId?: string;
	ebayAffiliateUrl?: string;
	affiliateUrl?: string;
	affiliatePartnerId?: string;
	affiliateStoreName?: string;
	affiliateClicks?: number;
	shopifyProductId?: string;
	wooCommerceProductId?: string;
	externalProductUrl?: string;
	externalProductId?: string;
	source?: "angelpage" | "ebay_sync" | "ebay_affiliate" | "shopify_sync" | "woocommerce_sync" | "scrape_sync";
	checkoutMode?: "stripe" | "ebay_redirect" | "affiliate_redirect";
	isPromoted?: boolean;
	/** Sample listing from `npm run seed:demo`: shown with a label, never sold. */
	isDemo?: boolean;
	crossPost?: Record<string, boolean>;
	socialPosting?: {
		facebook: boolean;
		instagram: boolean;
		tiktok: boolean;
		tiktokVideoUrl?: string;
	};
}

const productImageSchema = new Schema<IProductImage>({
	url: { type: String, required: true },
	altText: { type: String, default: "" },
});

const productSchema = new Schema<IProduct>(
	{
		name: { type: String, required: false },
		slug: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
		selectedCharityName: { type: String, required: false },
		selectedCharityId: { type: String, required: false },
		additionalInfo: { type: String, required: false },
		price: { type: Number, required: false },
		market: { type: String, enum: ["US", "GB", "CA"], index: true },
		// sample items only: how a demo direct-sale item is labelled (charity shop / seller)
		demoOrigin: {
			type: { type: String, enum: ["charity", "seller"] },
			label: { type: String },
		},
		currency: { type: String, enum: ["USD", "GBP", "CAD"] },
		compareAtPrice: { type: Number, min: 0 },
		previousPrice: { type: Number, min: 0 },
		priceDroppedAt: { type: Date, index: true },
		charityProfit: { type: Number, required: false },
		sellerSharePercent: { type: Number, default: 0, min: 0, max: 100 },
		sellerProfit: { type: Number, required: false },
		fulfillmentType: {
			type: String,
			enum: ["uk_shipping", "personal_delivery", "self_collect", "local_only"],
			default: "uk_shipping",
		},
		sellAreas: { type: [String], default: [] },
		category: { type: String, required: false },
		subcategory: { type: String, required: false },
		condition: { type: String, required: false },
		brand: { type: String, required: false },
		material: { type: String, required: false },
		color: { type: String, required: false },
		weight: { type: String, required: false },
		size: { type: String, required: false },
		dimensions: {
			type: {
				height: { type: String, default: "" },
				width: { type: String, default: "" },
				depth: { type: String, default: "" },
			},
			default: {},
		},

		images: {
			type: [productImageSchema],
			validate: [arrayLimit, "Maximum of 10 images are allowed."],
		},
		videos: {
			type: [productImageSchema],
			default: [],
		},
		quantity: { type: Number, default: 1, min: 1 },
		stockRemaining: { type: Number, default: 1, min: 0 },
		seller: { type: Schema.Types.ObjectId, ref: "User", required: false },
		charity: { type: Schema.Types.ObjectId, ref: "Charity", required: false },
		status: {
			type: String,
			enum: ["DRAFT", "PENDING_REVIEW", "LIVE", "REMOVED"],
			default: "DRAFT",
			required: false,
		},
		isArchived: { type: Boolean, default: false },
		ebayItemId: { type: String },
		ebayOfferId: { type: String },
		ebayAffiliateUrl: { type: String },
		affiliateUrl: { type: String },
		affiliatePartnerId: { type: String },
		// shown on the Buy button for seller "link" listings: "Buy on <store>"
		affiliateStoreName: { type: String, trim: true, maxlength: 60 },
		affiliateClicks: { type: Number, default: 0 },
		shopifyProductId: { type: String },
		wooCommerceProductId: { type: String },
		externalProductUrl: { type: String },
		externalProductId: { type: String },
		source: {
			type: String,
			enum: [
				"angelpage",
				"ebay_sync",
				"ebay_affiliate",
				"shopify_sync",
				"woocommerce_sync",
				"scrape_sync",
			],
			default: "angelpage",
		},
		checkoutMode: {
			type: String,
			enum: ["stripe", "ebay_redirect", "affiliate_redirect"],
			default: "stripe",
		},
		isPromoted: { type: Boolean, default: false },
		isDemo: { type: Boolean, default: false, index: true },
		// post this listing to the seller's/charity's own connected accounts when it goes live
		crossPost: {
			facebook: { type: Boolean, default: true },
			instagram: { type: Boolean, default: true },
			tiktok: { type: Boolean, default: true },
			linkedin: { type: Boolean, default: true },
			twitter: { type: Boolean, default: true },
		},
		socialPosting: {
			facebook: { type: Boolean, default: true },
			instagram: { type: Boolean, default: true },
			tiktok: { type: Boolean, default: false },
			tiktokVideoUrl: { type: String, default: "" },
		},
	},
	{ timestamps: true },
);
// Indexes for the public catalogue (thousands of products): listing pages,
// category pages and sitemap batches all filter on these.
productSchema.index({ status: 1, isArchived: 1, category: 1, _id: 1 });
productSchema.index({ status: 1, isArchived: 1, createdAt: -1 });
productSchema.index({ charity: 1, status: 1, isArchived: 1 });

// Price drops: remember the price a document was loaded with, stamp a cut on
// save, then tell shoppers watching the item (price alerts, favourites).
productSchema.post("init", function (doc: any) {
	doc.$locals.loadedPrice = doc.price;
	doc.$locals.loadedStock = doc.stockRemaining;
});
// New items (and older ones on their next save) get a market from the store
// link, the feed currency, or the seller's / charity's country.
productSchema.pre("save", async function () {
	const self: any = this;
	if (self.market && self.currency) return;
	const { resolveProductMarket, MARKET_CURRENCY } = await import("../utils/productMarket.js");
	if (!self.market) self.market = await resolveProductMarket(self);
	self.currency = MARKET_CURRENCY[self.market as "US" | "GB" | "CA"];
});
productSchema.pre("save", function (next) {
	const self: any = this;
	const before = Number(self.$locals?.loadedPrice);
	if (!self.isNew && self.isModified("price") && before > 0 && Number(self.price) > 0 && Number(self.price) < before) {
		self.previousPrice = before;
		self.priceDroppedAt = new Date();
		self.$locals.priceDrop = { from: before, to: Number(self.price) };
	}
	const stockBefore = Number(self.$locals?.loadedStock);
	if (!self.isNew && self.isModified("stockRemaining") && stockBefore <= 0 && Number(self.stockRemaining) > 0) {
		self.$locals.backInStock = true;
	}
	next();
});
productSchema.post("save", function (doc: any) {
	const drop = doc.$locals?.priceDrop;
	const restock = doc.$locals?.backInStock;
	doc.$locals.loadedPrice = doc.price;
	doc.$locals.loadedStock = doc.stockRemaining;
	if (!drop && !restock) return;
	doc.$locals.priceDrop = null;
	doc.$locals.backInStock = false;
	if (doc.status !== "LIVE" || doc.isArchived || doc.isDemo) return;
	// lazy import: the alerts service imports this model
	import("../services/priceAlerts.service.js")
		.then(m => {
			if (drop) return m.notifyPriceDrop(doc, drop.from);
			return m.notifyBackInStock(doc);
		})
		.catch(err => console.error("[price-alerts]", err?.message || err));
});

// Helper function to validate the number of images
function arrayLimit(val: IProductImage[]) {
  return val.length <= 10;
}
export default mongoose.model<IProduct>("Product", productSchema);
