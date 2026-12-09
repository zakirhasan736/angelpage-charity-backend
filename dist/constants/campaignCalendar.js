"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CAMPAIGN_CALENDAR = void 0;
exports.calendarForYear = calendarForYear;
exports.rollingCalendar = rollingCalendar;
/**
 * Seasonal campaign calendar that keeps itself up to date.
 *
 * Every day the server builds this year's and next year's campaigns from rules
 * and inserts the ones that are missing (admin edits are never overwritten):
 *   - fixed dates: Christmas, Valentine's, July 4, Canada Day, Halloween…
 *   - weekday rules: Thanksgiving (4th Thu Nov), Black Friday, Memorial Day,
 *     Labor Day, Mother's/Father's Day, Canadian Thanksgiving…
 *   - Easter (computus) and UK Mothering Sunday (3 weeks before Easter)
 *   - Islamic dates (Ramadan, Eid al-Fitr, Eid al-Adha) from the Umm al-Qura
 *     calendar built into Node (Intl); local moon sighting can move them a day
 *   - Hindu festivals (Holi, Durga Puja, Diwali), Lunar New Year and Hanukkah
 *     from a table of published dates (extend HINDU_DATES etc. for later years)
 */
const DAY = 864e5;
const iso = d => d.toISOString().slice(0, 10);
const D = s => new Date(`${s}T00:00:00Z`);
const END = s => new Date(`${s}T23:59:59Z`);
const addDays = (s, n) => iso(new Date(D(s).getTime() + n * DAY));
const MOON = "Expected date; it can move by a day with the moon sighting.";
const HINDU = "Expected date; it follows the Hindu calendar and can vary by region.";
/** nth weekday of a month (weekday 0=Sun), n=-1 for the last one. */
function nthWeekday(year, month, weekday, n) {
    if (n > 0) {
        const first = new Date(Date.UTC(year, month - 1, 1));
        const offset = (weekday - first.getUTCDay() + 7) % 7;
        return iso(new Date(Date.UTC(year, month - 1, 1 + offset + (n - 1) * 7)));
    }
    const last = new Date(Date.UTC(year, month, 0));
    const offset = (last.getUTCDay() - weekday + 7) % 7;
    return iso(new Date(Date.UTC(year, month, -offset)));
}
/** Western Easter Sunday (anonymous Gregorian algorithm). */
function easter(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return iso(new Date(Date.UTC(year, month - 1, day)));
}
let hijriFmt;
/** Gregorian date in `year` of a Hijri month/day (Umm al-Qura), or null. */
function hijriDate(year, hMonth, hDay) {
    try {
        hijriFmt || (hijriFmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { day: "numeric", month: "numeric", timeZone: "UTC" }));
        for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += DAY) {
            const parts = Object.fromEntries(hijriFmt.formatToParts(new Date(t)).map(x => [x.type, x.value]));
            if (Number(parts.month) === hMonth && Number(parts.day) === hDay)
                return iso(new Date(t));
        }
    }
    catch (_a) {
        /* Intl without the Islamic calendar: skip */
    }
    return null;
}
/** Published dates (main day). Add years here as they're announced. */
const HINDU_DATES = {
    holi: { 2026: "2026-03-04", 2027: "2027-03-22", 2028: "2028-03-10", 2029: "2029-03-01" },
    durgaPuja: { 2026: "2026-10-20", 2027: "2027-10-09", 2028: "2028-09-27" }, // Vijaya Dashami
    diwali: { 2026: "2026-11-08", 2027: "2027-10-29", 2028: "2028-10-17", 2029: "2029-11-05", 2030: "2030-10-26" },
};
const LUNAR_NEW_YEAR = { 2026: "2026-02-17", 2027: "2027-02-06", 2028: "2028-01-26", 2029: "2029-02-13" };
const HANUKKAH = { 2026: "2026-12-04", 2027: "2027-12-24", 2028: "2028-12-12", 2029: "2029-12-01" };
const GIFTS = ["gift", "jewellery", "watch", "perfume", "bag", "scarf"];
const FESTIVE_WEAR = ["dress", "kurta", "saree", "abaya", "dupatta", "suit", "shirt", "heels", "jewellery", "clutch"];
const HOME = ["decor", "lamp", "candle", "vase", "cushion", "tableware", "serving"];
const theme = (accent, tint) => ({ accent, tint });
/**
 * One campaign. `lead` = days the shop opens before the day, `tail` = days it stays after.
 * Keys are `<slug>-<year>` so each year is its own campaign (admins can edit one year).
 */
const make = (slug, year, eventDay, lead, tail, base) => eventDay
    ? Object.assign({ key: `${slug}-${year}`, eventDate: D(eventDay), startsAt: D(addDays(eventDay, -lead)), endsAt: END(addDays(eventDay, tail)), builtIn: true }, base) : null;
function calendarForYear(y) {
    const out = [
        make("new-year", y, `${y}-01-01`, 5, 6, {
            name: "New Year", kind: "seasonal", markets: [],
            headline: "New year, new finds",
            blurb: "Party outfits for the countdown, then fresh starts for the wardrobe and home.",
            greeting: "Happy New Year",
            keywords: ["party", "sequin", "dress", "heels", "organiser", "storage", "fitness"],
            theme: theme("#A16207", "#FDF7E8"),
        }),
        make("lunar-new-year", y, LUNAR_NEW_YEAR[y], 10, 2, {
            name: "Lunar New Year", kind: "religious", markets: [],
            headline: "Lunar New Year gifts",
            blurb: "Red and gold pieces, gifts and table settings for the new year.",
            greeting: "Happy Lunar New Year",
            keywords: ["red", "gold", ...GIFTS, ...HOME],
            theme: theme("#C2410C", "#FFF2EA"),
        }),
        make("valentines", y, `${y}-02-14`, 13, 0, {
            name: "Valentine’s Day", kind: "seasonal", markets: [],
            headline: "Gifts they’ll love",
            blurb: "Jewellery, perfume, date-night outfits and small surprises.",
            keywords: ["jewellery", "necklace", "perfume", "dress", "watch", "heart", "red"],
            theme: theme("#BE185D", "#FDEEF5"),
        }),
        make("ramadan", y, hijriDate(y, 9, 1), 9, 28, {
            name: "Ramadan", kind: "religious", markets: [],
            headline: "Ramadan essentials",
            blurb: "Modest wear, prayer and home pieces, and gifts to share at iftar.",
            greeting: "Ramadan Mubarak", dateNote: MOON,
            keywords: ["abaya", "modest", "maxi", "scarf", "hijab", "prayer", "dates", "serving", "lantern", ...HOME],
            categories: ["women", "men", "homeware"],
            theme: theme("#0E7490", "#EAF7FA"),
        }),
        make("eid-al-fitr", y, hijriDate(y, 10, 1), 14, 2, {
            name: "Eid al-Fitr", kind: "religious", markets: [],
            headline: "Eid outfits and gifts",
            blurb: "New clothes for Eid morning, gifts for family and pieces for the feast table.",
            greeting: "Eid Mubarak", dateNote: MOON,
            pushMessage: "Eid Mubarak! Eid outfits, gifts and home pieces are live, with deals from partner stores.",
            keywords: [...FESTIVE_WEAR, "abaya", "panjabi", "thobe", "attar", "perfume", ...GIFTS, "serving"],
            categories: ["women", "men", "children", "accessories", "jewellery", "homeware"],
            theme: theme("#047857", "#EAF7F1"),
        }),
        make("eid-al-adha", y, hijriDate(y, 12, 10), 10, 2, {
            name: "Eid al-Adha", kind: "religious", markets: [],
            headline: "Eid al-Adha: outfits, gifts and hosting",
            blurb: "Festive wear for the family and serving pieces for guests.",
            greeting: "Eid Mubarak", dateNote: MOON,
            keywords: [...FESTIVE_WEAR, "abaya", "panjabi", "thobe", "serving", "tableware", ...GIFTS],
            categories: ["women", "men", "children", "homeware"],
            theme: theme("#047857", "#EAF7F1"),
        }),
        make("holi", y, HINDU_DATES.holi[y], 10, 0, {
            name: "Holi", kind: "religious", markets: [],
            headline: "Holi, festival of colours",
            blurb: "White kurtas, bright accessories and gifts for the celebration.",
            greeting: "Happy Holi", dateNote: HINDU,
            keywords: ["kurta", "white", "colour", "sunglasses", "gift"],
            theme: theme("#C026D3", "#FBEFFC"),
        }),
        make("mothers-day-uk", y, addDays(easter(y), -21), 14, 0, {
            name: "Mother’s Day", kind: "seasonal", markets: ["GB"],
            headline: "Mother’s Day gifts",
            blurb: "Something lovely for mum, from jewellery and bags to home treats.",
            keywords: [...GIFTS, "flowers", "candle"],
            theme: theme("#BE185D", "#FDEEF5"),
        }),
        make("easter", y, easter(y), 14, 1, {
            name: "Easter", kind: "religious", markets: [],
            headline: "Easter gifts and spring style",
            blurb: "Spring outfits, gifts and table pieces for Easter Sunday.",
            greeting: "Happy Easter",
            keywords: ["spring", "dress", "children", "basket", ...GIFTS, ...HOME],
            theme: theme("#65A30D", "#F3F9E8"),
        }),
        make("mothers-day", y, nthWeekday(y, 5, 0, 2), 14, 0, {
            name: "Mother’s Day", kind: "seasonal", markets: ["US", "CA"],
            headline: "Mother’s Day gifts",
            blurb: "Something lovely for mom, from jewelry and bags to home treats.",
            keywords: [...GIFTS, "flowers", "candle"],
            theme: theme("#BE185D", "#FDEEF5"),
        }),
        make("memorial-day", y, nthWeekday(y, 5, 1, -1), 7, 0, {
            name: "Memorial Day sales", kind: "national", markets: ["US"],
            headline: "Memorial Day deals",
            blurb: "Early-summer offers from partner stores and sellers.",
            keywords: ["summer", "sandals", "outdoor", "grill", "sunglasses"],
            theme: theme("#1E3A8A", "#EEF2FB"),
        }),
        make("fathers-day", y, nthWeekday(y, 6, 0, 3), 14, 0, {
            name: "Father’s Day", kind: "seasonal", markets: ["US", "CA", "GB"],
            headline: "Father’s Day gifts",
            blurb: "Watches, tech, bags and weekend wear for dad.",
            keywords: ["watch", "wallet", "headphones", "shirt", "shoes", "tools", "gift"],
            categories: ["men", "electronics", "accessories"],
            theme: theme("#1E40AF", "#EEF2FB"),
        }),
        make("canada-day", y, `${y}-07-01`, 7, 0, {
            name: "Canada Day", kind: "national", markets: ["CA"],
            headline: "Canada Day deals",
            blurb: "Summer finds for the long weekend.",
            keywords: ["summer", "red", "outdoor", "picnic", "sandals"],
            theme: theme("#DC2626", "#FDEFEF"),
        }),
        make("july-4", y, `${y}-07-04`, 6, 1, {
            name: "Fourth of July", kind: "national", markets: ["US"],
            headline: "Fourth of July deals",
            blurb: "Summer style, outdoor and home finds for the holiday weekend.",
            keywords: ["summer", "outdoor", "picnic", "grill", "sandals", "shorts"],
            theme: theme("#1D4ED8", "#EEF3FF"),
        }),
        make("back-to-school", y, `${y}-09-01`, 31, 7, {
            name: "Back to school", kind: "shopping", markets: [],
            headline: "Back to school",
            blurb: "Backpacks, laptops, shoes and uniforms, for less.",
            keywords: ["backpack", "laptop", "school", "trainers", "uniform", "lunch", "headphones", "tablet"],
            categories: ["children", "electronics", "bags"],
            theme: theme("#CA8A04", "#FDF8E6"),
        }),
        make("uk-bank-holiday-august", y, nthWeekday(y, 8, 1, -1), 7, 0, {
            name: "August bank holiday", kind: "national", markets: ["GB"],
            headline: "Bank holiday deals",
            blurb: "End-of-summer offers for the long weekend.",
            keywords: ["sale", "summer", "outdoor", "home"],
            theme: theme("#0F766E", "#ECF8F6"),
        }),
        make("labor-day", y, nthWeekday(y, 9, 1, 1), 7, 0, {
            name: "Labor Day sales", kind: "national", markets: ["US", "CA"],
            headline: "Labor Day deals",
            blurb: "End-of-summer price drops across fashion, home and tech.",
            keywords: ["sale", "home", "electronics", "shoes"],
            theme: theme("#1E3A8A", "#EEF2FB"),
        }),
        make("durga-puja", y, HINDU_DATES.durgaPuja[y], 14, 1, {
            name: "Durga Puja", kind: "religious", markets: [],
            headline: "Durga Puja: festive wear and gifts",
            blurb: "Sarees, panjabis, jewellery and gifts for the five days of Puja.",
            greeting: "Shubho Durga Puja", dateNote: HINDU,
            keywords: ["saree", "panjabi", "kurta", "dhoti", "jewellery", "bangles", "earrings", ...GIFTS],
            categories: ["women", "men", "jewellery", "accessories"],
            theme: theme("#B91C1C", "#FDF0EF"),
        }),
        make("thanksgiving-ca", y, nthWeekday(y, 10, 1, 2), 10, 0, {
            name: "Thanksgiving (Canada)", kind: "national", markets: ["CA"],
            headline: "Thanksgiving hosting",
            blurb: "Tableware, serving pieces and autumn layers.",
            keywords: ["tableware", "serving", "autumn", "knit", "boots"],
            theme: theme("#B45309", "#FCF4EA"),
        }),
        make("diwali", y, HINDU_DATES.diwali[y], 14, 1, {
            name: "Diwali", kind: "religious", markets: [],
            headline: "Diwali: lights, gifts and festive wear",
            blurb: "Outfits for the festival of lights, gifts to share and pieces to light up the home.",
            greeting: "Happy Diwali", dateNote: HINDU,
            pushMessage: "Happy Diwali! Festive wear, gifts and home lights are live, with deals from partner stores.",
            keywords: ["saree", "kurta", "lehenga", "jewellery", "lamp", "candle", "lights", ...GIFTS, ...HOME],
            categories: ["women", "men", "jewellery", "homeware"],
            theme: theme("#C2410C", "#FFF2EA"),
        }),
        make("halloween", y, `${y}-10-31`, 16, 0, {
            name: "Halloween", kind: "seasonal", markets: ["US", "CA", "GB"],
            headline: "Halloween costumes and decor",
            blurb: "Costume pieces, party outfits and spooky home touches.",
            keywords: ["costume", "black", "party", "mask", "decor", "pumpkin"],
            theme: theme("#EA580C", "#FFF1E8"),
        }),
        make("thanksgiving", y, nthWeekday(y, 11, 4, 4), 10, 0, {
            name: "Thanksgiving", kind: "national", markets: ["US"],
            headline: "Thanksgiving hosting",
            blurb: "Tableware, serving pieces and cozy layers for the long weekend.",
            keywords: ["tableware", "serving", "autumn", "knit", "boots"],
            theme: theme("#B45309", "#FCF4EA"),
        }),
        make("black-friday", y, addDays(nthWeekday(y, 11, 4, 4), 1), 7, 3, {
            name: "Black Friday & Cyber Monday", kind: "shopping", markets: [],
            headline: "Black Friday deals",
            blurb: "The biggest price drops of the year from partner stores and sellers.",
            pushMessage: "Black Friday is live: the biggest price drops of the year on Angelpage.",
            keywords: ["electronics", "headphones", "laptop", "watch", "bag", "boots", "coat"],
            theme: theme("#111827", "#F1F1F3"),
        }),
        make("hanukkah", y, HANUKKAH[y], 10, 8, {
            name: "Hanukkah", kind: "religious", markets: [],
            headline: "Eight nights of gifts",
            blurb: "Thoughtful presents, candles and table pieces for every night of the festival.",
            greeting: "Happy Hanukkah",
            keywords: [...GIFTS, "candle", "menorah", ...HOME],
            categories: ["homeware", "accessories", "jewellery"],
            theme: theme("#1D4ED8", "#EEF3FF"),
        }),
        make("christmas", y, `${y}-12-25`, 24, 1, {
            name: "Christmas", kind: "religious", markets: [],
            headline: "Christmas gifts for everyone on your list",
            blurb: "Gifts, party outfits and festive home pieces, with partner stores and sellers in one place.",
            greeting: "Merry Christmas",
            pushMessage: "Christmas gift picks are live: deals on bags, jewellery, tech and home.",
            keywords: [...GIFTS, "christmas", "jumper", "sweater", "party", "headphones", "toy", ...HOME],
            categories: ["women", "men", "children", "homeware", "accessories", "electronics"],
            theme: theme("#B91C1C", "#FDF0EF"),
        }),
        make("boxing-day", y, `${y}-12-26`, 0, 5, {
            name: "Boxing Day sales", kind: "shopping", markets: ["GB", "CA"],
            headline: "Boxing Day deals",
            blurb: "Price drops and partner-store offers after Christmas.",
            keywords: ["sale", "coat", "boots", "bag", "headphones"],
            theme: theme("#0F766E", "#ECF8F6"),
        }),
    ];
    return out.filter(Boolean);
}
/** This year's and next year's campaigns (what the daily seed inserts). */
function rollingCalendar(now = new Date()) {
    const y = now.getUTCFullYear();
    return [...calendarForYear(y), ...calendarForYear(y + 1)].filter(c => c.endsAt >= now);
}
/** Back-compat for code that imported the old fixed list. */
exports.CAMPAIGN_CALENDAR = rollingCalendar();
