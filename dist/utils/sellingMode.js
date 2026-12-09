"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROTECTED_PRODUCT_FIELDS = exports.parseSellingMode = exports.SELLING_MODES = void 0;
exports.sellingModeFields = sellingModeFields;
/**
 * How a seller's own listing is sold:
 *   "direct" - bought on Angelpage (cart, Stripe checkout, our order flow)
 *   "link"   - an affiliate / outbound listing: the Buy button sends the
 *              shopper to the seller's own store (or eBay, Amazon, Etsy...)
 * Feed imports (affiliate connections) set their own fields and don't use this.
 */
const safeOutboundUrl_js_1 = require("./safeOutboundUrl.js");
exports.SELLING_MODES = ["direct", "link"];
const parseSellingMode = value => (String(value || "").toLowerCase() === "link" ? "link" : "direct");
exports.parseSellingMode = parseSellingMode;
/**
 * Fields to set on a product for a selling mode.
 * Returns { error } when a link listing has no valid public URL.
 */
function sellingModeFields({ sellingMode, affiliateUrl, storeName }) {
    if ((0, exports.parseSellingMode)(sellingMode) === "direct") {
        return { checkoutMode: "stripe", affiliateUrl: undefined, affiliateStoreName: undefined };
    }
    const url = (0, safeOutboundUrl_js_1.cleanPublicUrl)(affiliateUrl);
    if (!url)
        return { error: "Add the full link to this item in your store (https://…)." };
    let store = String(storeName || "").trim().slice(0, 60);
    if (!store) {
        try {
            store = new URL(url).hostname.replace(/^www\./, "");
        }
        catch (_a) {
            store = "";
        }
    }
    return { checkoutMode: "affiliate_redirect", affiliateUrl: url, affiliateStoreName: store };
}
/** Fields a seller may never set through the edit endpoint. */
exports.PROTECTED_PRODUCT_FIELDS = [
    "_id", "seller", "charity", "status", "isArchived", "isDemo", "checkoutMode", "source",
    "affiliateUrl", "affiliateStoreName", "affiliatePartnerId", "affiliateClicks", "ebayItemId",
    "ebayAffiliateUrl", "charityProfit", "sellerProfit", "slug", "stockRemaining", "isPromoted",
    "promotedUntil", "createdAt", "updatedAt", "reviewedBy", "reviewNote",
    // deal fields: only feeds and the price-drop hook set these, so a seller can't invent a "was" price
    "compareAtPrice", "previousPrice", "priceDroppedAt",
];
