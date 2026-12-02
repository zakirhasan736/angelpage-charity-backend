"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.canonicalCategory = canonicalCategory;
exports.mapToShopCategory = mapToShopCategory;
/**
 * Place an imported (affiliate) product into the shop taxonomy, so it shows
 * on category pages and in the mega menu instead of a catch-all bucket.
 *
 * Looks at the feed's own category text first, then the product name.
 * Returns { category, subcategory } or null when nothing matches.
 */
const productCategories_js_1 = require("../constants/productCategories.js");
// keyword -> [category, subcategory]; first match wins, so order matters
const RULES = [
    // children first, so "kids sneakers" doesn't land in Shoes
    [/\b(baby|babies|toddler|infant|kid'?s?|child(ren)?'?s?|boys?|girls?|nursery|romper|onesie)\b/, ["Children", "Clothing"]],
    [/\b(book|novel|paperback|hardback|hardcover|cookbook)s?\b/, ["Books", "Fiction"]],
    [/\b(phone|smartphone|iphone|android)s?\b/, ["Electronics", "Phones"]],
    [/\b(laptop|notebook computer|chromebook|macbook)s?\b/, ["Electronics", "Laptops"]],
    [/\b(tablet|ipad|e-?reader|kindle)s?\b/, ["Electronics", "Tablets"]],
    [/\b(headphone|earbud|earphone|headset|airpod)s?\b/, ["Electronics", "headphone"]],
    [/\b(monitor|display screen)s?\b/, ["Electronics", "monitor"]],
    [/\b(camera|speaker|console|electronics?|charger|keyboard|smartwatch)s?\b/, ["Electronics", "Phones"]],
    [/\b(ring|necklace|pendant|earring|bracelet|bangle|jewel(le)?ry|watch(es)?|anklet)s?\b/, ["Jewellery", null]],
    [/\b(sneaker|trainer|boot|heel|sandal|loafer|clog|shoe|slipper|ballet flat|pump|mule)s?\b/, ["Shoes", null]],
    [/\b(handbag|purse|tote|clutch|backpack|rucksack|duffel|holdall|suitcase|luggage|satchel|crossbody|bag)s?\b/, ["Bags", null]],
    [/\b(sunglass(es)?|wallet|belt|hat|cap|beanie|scarf|scarves|glove|brooch|hair clip|scrunchie)s?\b/, ["Accessories", null]],
    [/\b(vase|lamp|mug|cup|plate|bowl|teapot|cushion|pillow|blanket|throw|duvet|bedding|curtain|rug|candle|planter|furniture|chair|table|kitchen|cookware|cutlery|decor|homeware)s?\b/, ["Homeware", null]],
    [/\b(women'?s?|ladies|womens)\b/, ["Women", null]],
    [/\b(men'?s?|mens)\b/, ["Men", null]],
    [/\b(dress|skirt|blouse|top|shirt|t-?shirt|tee|jeans|trousers|pants|shorts|jacket|coat|hoodie|sweater|jumper|cardigan|knit|jumpsuit|swim|clothing|apparel)s?\b/, ["Clothing", null]],
];
const SUB_HINTS = {
    Shoes: [[/boot/, "Boots"], [/(sneaker|trainer)/, "Trainers"], [/heel|pump/, "Heels"], [/sandal/, "Sandals"], [/clog/, "Clogs"], [/./, "Flats"]],
    Bags: [[/backpack|rucksack/, "Backpacks"], [/clutch/, "Clutch Bags"], [/suitcase/, "Suitcases"], [/duffel|holdall|travel|luggage/, "Travel Bags"], [/./, "Handbags"]],
    Accessories: [[/sunglass/, "Sunglasses"], [/wallet/, "Wallets"], [/belt/, "Belts"], [/hat|cap|beanie/, "Hats"], [/scar(f|ves)/, "Scarves"], [/brooch|pin/, "Pins & Brooches"], [/purse/, "Purses"], [/./, "Hair Accessories"]],
    Jewellery: [[/earring/, "Earrings"], [/necklace|pendant/, "Necklaces"], [/watch/, "Watches"], [/ring/, "Rings"], [/bracelet|bangle/, "Bracelets"], [/./, "Jewellery Sets"]],
    Homeware: [[/lamp|vase|candle|planter|mirror|frame/, "Decor"], [/cup|mug|plate|bowl|crockery/, "crockery"], [/cutlery/, "cutlery"], [/bedding|duvet|pillow|blanket/, "bedding"], [/curtain/, "curtains"], [/chair|table|furniture/, "Furniture"], [/kitchen|cookware|teapot/, "Kitchenware"], [/./, "Decor"]],
    Clothing: [[/dress/, "Dresses"], [/skirt/, "Skirts"], [/jeans/, "Jeans"], [/trouser|pants/, "Trousers"], [/short/, "Shorts"], [/jumpsuit/, "Jumpsuits"], [/swim/, "Swimwear"], [/coat/, "Coats"], [/jacket/, "Jackets"], [/knit|sweater|jumper|cardigan/, "Knitwear"], [/./, "Tops"]],
};
SUB_HINTS.Women = SUB_HINTS.Clothing;
SUB_HINTS.Books = [[/child|kid|picture book|baby/, "Children's Books"], [/cook|recipe|guide|history|biography|memoir|self-help|business|travel/, "Non-Fiction"], [/./, "Fiction"]];
SUB_HINTS.Electronics = [[/laptop|notebook|macbook|chromebook/, "Laptops"], [/tablet|ipad|kindle|reader/, "Tablets"], [/headphone|earbud|earphone|headset/, "headphone"], [/monitor|display/, "monitor"], [/lamp|light/, "light"], [/./, "Phones"]];
SUB_HINTS.Men = [[/shirt/, "Shirts"], [/jeans/, "Jeans"], [/trouser|pants/, "Trousers"], [/coat/, "Coats"], [/./, "Jackets"]];
const CANON = new Map(productCategories_js_1.PRODUCT_CATEGORIES.map((c) => [c.name.toLowerCase(), c.name]));
/** "Homeware" / "homeware" -> "Homeware"; anything else -> null. */
function canonicalCategory(name) {
    return CANON.get(String(name || "").trim().toLowerCase()) || null;
}
function mapToShopCategory(rawCategory, name, fallback) {
    const exact = canonicalCategory(rawCategory);
    const hay = `${rawCategory || ""} ${name || ""}`.toLowerCase();
    let category = exact;
    let sub = null;
    if (!category) {
        for (const [re, [cat, s]] of RULES) {
            if (re.test(hay)) {
                category = cat;
                sub = s;
                break;
            }
        }
    }
    if (!category)
        category = canonicalCategory(fallback);
    if (!category)
        return null;
    if (!sub && SUB_HINTS[category]) {
        const hit = SUB_HINTS[category].find(([re]) => re.test(hay));
        sub = hit ? hit[1] : null;
    }
    return { category, subcategory: sub || "" };
}
