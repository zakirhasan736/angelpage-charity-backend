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
exports.ensureCampaignSeed = ensureCampaignSeed;
exports.activeCampaigns = activeCampaigns;
exports.processCampaignAnnouncements = processCampaignAnnouncements;
exports.startCampaignJob = startCampaignJob;
const Campaign_model_js_1 = __importDefault(require("../models/Campaign.model.js"));
const campaignCalendar_js_1 = require("../constants/campaignCalendar.js");
const priceAlerts_service_js_1 = require("./priceAlerts.service.js");
let seededAt = 0;
/**
 * Insert this year's and next year's built-in campaigns that are missing.
 * Runs at most once a day per server, so new years appear on their own;
 * existing campaigns (and admin edits to them) are never overwritten.
 */
function ensureCampaignSeed() {
    return __awaiter(this, arguments, void 0, function* ({ force = false } = {}) {
        if (!force && Date.now() - seededAt < 24 * 60 * 60 * 1000)
            return;
        const ops = (0, campaignCalendar_js_1.rollingCalendar)().map(c => ({
            updateOne: { filter: { key: c.key }, update: { $setOnInsert: c }, upsert: true },
        }));
        if (ops.length)
            yield Campaign_model_js_1.default.bulkWrite(ops, { ordered: false });
        seededAt = Date.now();
    });
}
const marketFilter = market => market && ["US", "CA", "GB"].includes(market)
    ? { $or: [{ markets: { $size: 0 } }, { markets: market }] }
    : {};
/** Live campaigns for a market (most specific first) plus the next few coming up. */
function activeCampaigns(market_1) {
    return __awaiter(this, arguments, void 0, function* (market, now = new Date()) {
        yield ensureCampaignSeed();
        const base = Object.assign({ active: true }, marketFilter(market));
        const [live, upcoming] = yield Promise.all([
            Campaign_model_js_1.default.find(Object.assign(Object.assign({}, base), { startsAt: { $lte: now }, endsAt: { $gte: now } })).sort({ eventDate: 1 }).lean(),
            Campaign_model_js_1.default.find(Object.assign(Object.assign({}, base), { startsAt: { $gt: now } })).sort({ startsAt: 1 }).limit(6).lean(),
        ]);
        // shopping for the nearest event first, market-only campaigns ahead of global ones on ties
        live.sort((a, b) => {
            var _a, _b;
            const d = new Date(a.eventDate) - new Date(b.eventDate);
            if (d)
                return d;
            return (((_a = b.markets) === null || _a === void 0 ? void 0 : _a.length) ? 1 : 0) - (((_b = a.markets) === null || _b === void 0 ? void 0 : _b.length) ? 1 : 0);
        });
        return { live, upcoming };
    });
}
/** Hourly: announce campaigns that started in the last two days to deal-alert subscribers. */
function processCampaignAnnouncements() {
    return __awaiter(this, arguments, void 0, function* (now = new Date()) {
        yield ensureCampaignSeed();
        const due = yield Campaign_model_js_1.default.find({
            active: true,
            announcedAt: { $exists: false },
            startsAt: { $lte: now, $gte: new Date(now.getTime() - 2 * 864e5) },
        });
        for (const c of due) {
            const sent = yield (0, priceAlerts_service_js_1.announceCampaign)(c).catch(() => 0);
            c.announcedAt = new Date();
            yield c.save();
            console.log(`[campaigns] announced ${c.key} to ${sent} subscribers`);
        }
    });
}
function startCampaignJob() {
    if (process.env.CAMPAIGN_JOB_DISABLED === "true")
        return;
    const run = () => processCampaignAnnouncements().catch(err => console.error("[campaigns]", err.message));
    setTimeout(run, 60 * 1000);
    setInterval(run, 60 * 60 * 1000);
}
