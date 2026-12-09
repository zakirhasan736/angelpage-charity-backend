"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.notifyPriceDrop = notifyPriceDrop;
exports.notifyBackInStock = notifyBackInStock;
exports.announceCampaign = announceCampaign;
const PriceAlert_model_js_1 = __importDefault(require("../models/PriceAlert.model.js"));
const Favorite_model_1 = __importDefault(require("../models/Favorite.model"));
const notifyUser_js_1 = require("../utils/notifyUser.js");
const money = n => `$${Number(n).toFixed(2)}`;
const productLink = p => `/product/${p.slug || p._id}`;
/**
 * An item got cheaper. Tell everyone with a matching alert, plus shoppers who
 * saved it to favourites (once a day per item at most).
 */
function notifyPriceDrop(product, fromPrice) {
    return __awaiter(this, void 0, void 0, function* () {
        const price = Number(product.price);
        if (!price || !(fromPrice > price))
            return 0;
        const pct = Math.round(((fromPrice - price) / fromPrice) * 100);
        if (pct < 1)
            return 0;
        const name = product.name || "An item you’re watching";
        const metadata = {
            productId: String(product._id),
            slug: product.slug,
            url: productLink(product),
            price,
            previousPrice: fromPrice,
            percentOff: pct,
        };
        const alerts = yield PriceAlert_model_js_1.default.find({ product: product._id, kind: "product", active: true }).lean();
        const told = new Set();
        for (const a of alerts) {
            if (a.targetPrice && price > a.targetPrice)
                continue; // not low enough yet
            if (a.lastNotifiedPrice && price >= a.lastNotifiedPrice)
                continue; // already told about this price
            told.add(String(a.user));
            yield (0, notifyUser_js_1.pushNotification)({
                recipientId: a.user,
                recipientType: a.userType || "USER",
                notificationType: "PRICE_DROP",
                message: `${name} is now ${money(price)} (was ${money(fromPrice)}, ${pct}% off).`,
                metadata,
            }).catch(() => null);
            yield PriceAlert_model_js_1.default.updateOne({ _id: a._id }, Object.assign({ lastNotifiedAt: new Date(), lastNotifiedPrice: price }, (a.targetPrice ? { active: false } : {})));
        }
        // favourites: a softer nudge, only for cuts worth hearing about (5%+)
        if (pct >= 5) {
            const favs = yield Favorite_model_1.default.find({ items: { $elemMatch: { itemId: String(product._id), type: "Product" } } })
                .select("user")
                .lean();
            for (const f of favs) {
                if (!f.user || told.has(String(f.user)))
                    continue;
                told.add(String(f.user));
                yield (0, notifyUser_js_1.pushNotification)({
                    recipientId: f.user,
                    recipientType: "USER",
                    notificationType: "PRICE_DROP",
                    message: `Price drop on a saved item: ${name} is now ${money(price)} (${pct}% off).`,
                    metadata,
                }).catch(() => null);
            }
        }
        return told.size;
    });
}
function notifyBackInStock(product) {
    return __awaiter(this, void 0, void 0, function* () {
        const alerts = yield PriceAlert_model_js_1.default.find({ product: product._id, kind: "product", active: true }).lean();
        for (const a of alerts) {
            yield (0, notifyUser_js_1.pushNotification)({
                recipientId: a.user,
                recipientType: a.userType || "USER",
                notificationType: "BACK_IN_STOCK",
                message: `${product.name || "An item you’re watching"} is back in stock at ${money(product.price)}.`,
                metadata: { productId: String(product._id), slug: product.slug, url: productLink(product) },
            }).catch(() => null);
        }
        return alerts.length;
    });
}
/** Announce a campaign (Eid, Christmas, Black Friday…) to deal-alert subscribers, once each. */
function announceCampaign(campaign) {
    return __awaiter(this, void 0, void 0, function* () {
        const subs = yield PriceAlert_model_js_1.default.find({ kind: "deals", active: true, announced: { $ne: campaign.key } })
            .select("user userType")
            .lean();
        for (const s of subs) {
            yield (0, notifyUser_js_1.pushNotification)({
                recipientId: s.user,
                recipientType: s.userType || "USER",
                notificationType: "DEAL_ALERT",
                message: campaign.pushMessage || `${campaign.name}: ${campaign.headline}`,
                metadata: { campaign: campaign.key, url: `/deals/${campaign.key}` },
            }).catch(() => null);
        }
        if (subs.length) {
            yield PriceAlert_model_js_1.default.updateMany({ _id: { $in: subs.map(s => s._id) } }, { $addToSet: { announced: campaign.key } });
        }
        return subs.length;
    });
}
