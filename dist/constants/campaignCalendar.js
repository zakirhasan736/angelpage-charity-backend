"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CAMPAIGN_CALENDAR = void 0;
/**
 * Built-in campaign calendar (seeded once; admins can edit afterwards).
 * Lunar dates (Ramadan, Eid, Holi, Durga Puja, Diwali) are the expected dates
 * and can move by a day with moon sighting; each one carries a dateNote.
 * Windows: the shop-for-it period before the day, and a day or two after.
 */
const D = s => new Date(`${s}T00:00:00Z`);
const END = s => new Date(`${s}T23:59:59Z`);
const MOON = "Expected date; it can move by a day with the moon sighting.";
const GIFTS = ["gift", "jewellery", "watch", "perfume", "bag", "scarf"];
const FESTIVE_WEAR = ["dress", "kurta", "saree", "abaya", "dupatta", "suit", "shirt", "heels", "jewellery", "clutch"];
const HOME = ["decor", "lamp", "candle", "vase", "cushion", "tableware", "serving"];
const c = (key, name, kind, markets, eventDate, start, end, extra) => (Object.assign({ key,
    name,
    kind,
    markets, eventDate: D(eventDate), startsAt: D(start), endsAt: END(end), builtIn: true }, extra));
exports.CAMPAIGN_CALENDAR = [
    // ── 2026 holiday season ─────────────────────────────────────────────
    c("hanukkah-2026", "Hanukkah", "religious", [], "2026-12-04", "2026-11-25", "2026-12-12", {
        headline: "Eight nights of gifts",
        blurb: "Thoughtful presents, candles and table pieces for every night of the festival.",
        greeting: "Happy Hanukkah",
        keywords: [...GIFTS, "candle", "menorah", ...HOME],
        categories: ["homeware", "accessories", "jewellery"],
        theme: { accent: "#1D4ED8", tint: "#EEF3FF" },
    }),
    c("christmas-2026", "Christmas", "religious", [], "2026-12-25", "2026-12-01", "2026-12-26", {
        headline: "Christmas gifts for everyone on your list",
        blurb: "Gifts, party outfits and festive home pieces, with partner stores and sellers in one place.",
        greeting: "Merry Christmas",
        pushMessage: "Christmas gift picks are live: deals on bags, jewellery, tech and home.",
        keywords: [...GIFTS, "christmas", "jumper", "sweater", "party", "headphones", "toy", ...HOME],
        categories: ["women", "men", "children", "homeware", "accessories", "electronics"],
        theme: { accent: "#B91C1C", tint: "#FDF0EF" },
    }),
    c("boxing-day-2026", "Boxing Day sales", "shopping", ["GB", "CA"], "2026-12-26", "2026-12-26", "2026-12-31", {
        headline: "Boxing Day deals",
        blurb: "Price drops and partner-store offers after Christmas.",
        keywords: ["sale", "coat", "boots", "bag", "headphones"],
        theme: { accent: "#0F766E", tint: "#ECF8F6" },
    }),
    c("new-year-2027", "New Year", "seasonal", [], "2027-01-01", "2026-12-27", "2027-01-07", {
        headline: "New year, new finds",
        blurb: "Party outfits for the countdown, then fresh starts for the wardrobe and home.",
        greeting: "Happy New Year",
        keywords: ["party", "sequin", "dress", "heels", "organiser", "storage", "fitness"],
        theme: { accent: "#A16207", tint: "#FDF7E8" },
    }),
    // ── 2027 ────────────────────────────────────────────────────────────
    c("lunar-new-year-2027", "Lunar New Year", "religious", [], "2027-02-06", "2027-01-27", "2027-02-08", {
        headline: "Lunar New Year gifts",
        blurb: "Red and gold pieces, gifts and table settings for the new year.",
        greeting: "Happy Lunar New Year",
        keywords: ["red", "gold", ...GIFTS, ...HOME],
        theme: { accent: "#C2410C", tint: "#FFF2EA" },
    }),
    c("valentines-2027", "Valentine’s Day", "seasonal", [], "2027-02-14", "2027-02-01", "2027-02-14", {
        headline: "Gifts they’ll love",
        blurb: "Jewellery, perfume, date-night outfits and small surprises.",
        keywords: ["jewellery", "necklace", "perfume", "dress", "watch", "heart", "red"],
        theme: { accent: "#BE185D", tint: "#FDEEF5" },
    }),
    c("ramadan-2027", "Ramadan", "religious", [], "2027-02-08", "2027-01-30", "2027-03-08", {
        headline: "Ramadan essentials",
        blurb: "Modest wear, prayer and home pieces, and gifts to share at iftar.",
        greeting: "Ramadan Mubarak",
        dateNote: MOON,
        keywords: ["abaya", "modest", "maxi", "scarf", "hijab", "prayer", "dates", "serving", "lantern", ...HOME],
        categories: ["women", "men", "homeware"],
        theme: { accent: "#0E7490", tint: "#EAF7FA" },
    }),
    c("mothers-day-uk-2027", "Mother’s Day", "seasonal", ["GB"], "2027-03-07", "2027-02-21", "2027-03-07", {
        headline: "Mother’s Day gifts",
        blurb: "Something lovely for mum, from jewellery and bags to home treats.",
        keywords: [...GIFTS, "flowers", "candle"],
        theme: { accent: "#BE185D", tint: "#FDEEF5" },
    }),
    c("eid-al-fitr-2027", "Eid al-Fitr", "religious", [], "2027-03-10", "2027-02-24", "2027-03-12", {
        headline: "Eid outfits and gifts",
        blurb: "New clothes for Eid morning, gifts for family and pieces for the feast table.",
        greeting: "Eid Mubarak",
        pushMessage: "Eid Mubarak! Eid outfits, gifts and home pieces are live, with deals from partner stores.",
        dateNote: MOON,
        keywords: [...FESTIVE_WEAR, "abaya", "panjabi", "thobe", "attar", "perfume", ...GIFTS, "serving"],
        categories: ["women", "men", "children", "accessories", "jewellery", "homeware"],
        theme: { accent: "#047857", tint: "#EAF7F1" },
    }),
    c("holi-2027", "Holi", "religious", [], "2027-03-22", "2027-03-12", "2027-03-22", {
        headline: "Holi, festival of colours",
        blurb: "White kurtas, bright accessories and gifts for the celebration.",
        greeting: "Happy Holi",
        dateNote: MOON,
        keywords: ["kurta", "white", "colour", "sunglasses", "gift"],
        theme: { accent: "#C026D3", tint: "#FBEFFC" },
    }),
    c("easter-2027", "Easter", "religious", [], "2027-03-28", "2027-03-14", "2027-03-29", {
        headline: "Easter gifts and spring style",
        blurb: "Spring outfits, gifts and table pieces for Easter Sunday.",
        greeting: "Happy Easter",
        keywords: ["spring", "dress", "children", "basket", ...GIFTS, ...HOME],
        theme: { accent: "#65A30D", tint: "#F3F9E8" },
    }),
    c("mothers-day-2027", "Mother’s Day", "seasonal", ["US", "CA"], "2027-05-09", "2027-04-25", "2027-05-09", {
        headline: "Mother’s Day gifts",
        blurb: "Something lovely for mom, from jewelry and bags to home treats.",
        keywords: [...GIFTS, "flowers", "candle"],
        theme: { accent: "#BE185D", tint: "#FDEEF5" },
    }),
    c("eid-al-adha-2027", "Eid al-Adha", "religious", [], "2027-05-16", "2027-05-06", "2027-05-18", {
        headline: "Eid al-Adha: outfits, gifts and hosting",
        blurb: "Festive wear for the family and serving pieces for guests.",
        greeting: "Eid Mubarak",
        dateNote: MOON,
        keywords: [...FESTIVE_WEAR, "abaya", "panjabi", "thobe", "serving", "tableware", ...GIFTS],
        categories: ["women", "men", "children", "homeware"],
        theme: { accent: "#047857", tint: "#EAF7F1" },
    }),
    c("memorial-day-2027", "Memorial Day sales", "national", ["US"], "2027-05-31", "2027-05-24", "2027-05-31", {
        headline: "Memorial Day deals",
        blurb: "Early-summer offers from partner stores and sellers.",
        keywords: ["summer", "sandals", "outdoor", "grill", "sunglasses"],
        theme: { accent: "#1E3A8A", tint: "#EEF2FB" },
    }),
    c("fathers-day-2027", "Father’s Day", "seasonal", ["US", "CA", "GB"], "2027-06-20", "2027-06-06", "2027-06-20", {
        headline: "Father’s Day gifts",
        blurb: "Watches, tech, bags and weekend wear for dad.",
        keywords: ["watch", "wallet", "headphones", "shirt", "shoes", "tools", "gift"],
        categories: ["men", "electronics", "accessories"],
        theme: { accent: "#1E40AF", tint: "#EEF2FB" },
    }),
    c("canada-day-2027", "Canada Day", "national", ["CA"], "2027-07-01", "2027-06-24", "2027-07-01", {
        headline: "Canada Day deals",
        blurb: "Summer finds for the long weekend.",
        keywords: ["summer", "red", "outdoor", "picnic", "sandals"],
        theme: { accent: "#DC2626", tint: "#FDEFEF" },
    }),
    c("july-4-2027", "Fourth of July", "national", ["US"], "2027-07-04", "2027-06-28", "2027-07-05", {
        headline: "Fourth of July deals",
        blurb: "Summer style, outdoor and home finds for the holiday weekend.",
        keywords: ["summer", "outdoor", "picnic", "grill", "sandals", "shorts"],
        theme: { accent: "#1D4ED8", tint: "#EEF3FF" },
    }),
    c("back-to-school-2027", "Back to school", "shopping", [], "2027-09-01", "2027-08-01", "2027-09-08", {
        headline: "Back to school",
        blurb: "Backpacks, laptops, shoes and uniforms, for less.",
        keywords: ["backpack", "laptop", "school", "trainers", "uniform", "lunch", "headphones", "tablet"],
        categories: ["children", "electronics", "bags"],
        theme: { accent: "#CA8A04", tint: "#FDF8E6" },
    }),
    c("labor-day-2027", "Labor Day sales", "national", ["US", "CA"], "2027-09-06", "2027-08-30", "2027-09-06", {
        headline: "Labor Day deals",
        blurb: "End-of-summer price drops across fashion, home and tech.",
        keywords: ["sale", "home", "electronics", "shoes"],
        theme: { accent: "#1E3A8A", tint: "#EEF2FB" },
    }),
    c("durga-puja-2027", "Durga Puja", "religious", [], "2027-10-09", "2027-09-25", "2027-10-10", {
        headline: "Durga Puja: festive wear and gifts",
        blurb: "Sarees, panjabis, jewellery and gifts for the five days of Puja.",
        greeting: "Shubho Durga Puja",
        dateNote: "Main days are expected around 5–9 October; dates follow the Hindu calendar.",
        keywords: ["saree", "panjabi", "kurta", "dhoti", "jewellery", "bangles", "earrings", ...GIFTS],
        categories: ["women", "men", "jewellery", "accessories"],
        theme: { accent: "#B91C1C", tint: "#FDF0EF" },
    }),
    c("thanksgiving-ca-2027", "Thanksgiving (Canada)", "national", ["CA"], "2027-10-11", "2027-10-01", "2027-10-11", {
        headline: "Thanksgiving hosting",
        blurb: "Tableware, serving pieces and autumn layers.",
        keywords: ["tableware", "serving", "autumn", "knit", "boots"],
        theme: { accent: "#B45309", tint: "#FCF4EA" },
    }),
    c("diwali-2027", "Diwali", "religious", [], "2027-10-29", "2027-10-15", "2027-10-30", {
        headline: "Diwali: lights, gifts and festive wear",
        blurb: "Outfits for the festival of lights, gifts to share and pieces to light up the home.",
        greeting: "Happy Diwali",
        pushMessage: "Happy Diwali! Festive wear, gifts and home lights are live, with deals from partner stores.",
        dateNote: "Expected date; it follows the Hindu calendar.",
        keywords: ["saree", "kurta", "lehenga", "jewellery", "lamp", "candle", "lights", ...GIFTS, ...HOME],
        categories: ["women", "men", "jewellery", "homeware"],
        theme: { accent: "#C2410C", tint: "#FFF2EA" },
    }),
    c("halloween-2027", "Halloween", "seasonal", ["US", "CA", "GB"], "2027-10-31", "2027-10-15", "2027-10-31", {
        headline: "Halloween costumes and decor",
        blurb: "Costume pieces, party outfits and spooky home touches.",
        keywords: ["costume", "black", "party", "mask", "decor", "pumpkin"],
        theme: { accent: "#EA580C", tint: "#FFF1E8" },
    }),
    c("thanksgiving-2027", "Thanksgiving", "national", ["US"], "2027-11-25", "2027-11-15", "2027-11-25", {
        headline: "Thanksgiving hosting",
        blurb: "Tableware, serving pieces and cozy layers for the long weekend.",
        keywords: ["tableware", "serving", "autumn", "knit", "boots"],
        theme: { accent: "#B45309", tint: "#FCF4EA" },
    }),
    c("black-friday-2027", "Black Friday & Cyber Monday", "shopping", [], "2027-11-26", "2027-11-19", "2027-11-29", {
        headline: "Black Friday deals",
        blurb: "The biggest price drops of the year from partner stores and sellers.",
        pushMessage: "Black Friday is live: the biggest price drops of the year on Angelpage.",
        keywords: ["electronics", "headphones", "laptop", "watch", "bag", "boots", "coat"],
        theme: { accent: "#111827", tint: "#F1F1F3" },
    }),
    c("christmas-2027", "Christmas", "religious", [], "2027-12-25", "2027-11-30", "2027-12-26", {
        headline: "Christmas gifts for everyone on your list",
        blurb: "Gifts, party outfits and festive home pieces, with partner stores and sellers in one place.",
        greeting: "Merry Christmas",
        keywords: [...GIFTS, "christmas", "jumper", "sweater", "party", "headphones", "toy", ...HOME],
        categories: ["women", "men", "children", "homeware", "accessories", "electronics"],
        theme: { accent: "#B91C1C", tint: "#FDF0EF" },
    }),
    c("hanukkah-2027", "Hanukkah", "religious", [], "2027-12-24", "2027-12-14", "2028-01-01", {
        headline: "Eight nights of gifts",
        blurb: "Thoughtful presents, candles and table pieces for every night of the festival.",
        greeting: "Happy Hanukkah",
        keywords: [...GIFTS, "candle", "menorah", ...HOME],
        theme: { accent: "#1D4ED8", tint: "#EEF3FF" },
    }),
];
