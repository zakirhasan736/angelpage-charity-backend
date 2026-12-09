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
exports.cronTick = exports.adminAnnounce = exports.adminDelete = exports.adminUpdate = exports.adminCreate = exports.adminList = exports.getCampaign = exports.getActive = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const Campaign_model_js_1 = __importDefault(require("../../models/Campaign.model.js"));
const campaigns_service_js_1 = require("../../services/campaigns.service.js");
const priceAlerts_service_js_1 = require("../../services/priceAlerts.service.js");
const productSearch_service_js_1 = require("../../services/productSearch.service.js");
const productMarket_js_1 = require("../../utils/productMarket.js");
const PUBLIC_FIELDS = "key name kind markets eventDate startsAt endsAt headline blurb greeting dateNote keywords categories theme";
const pick = c => {
    const out = {};
    for (const f of PUBLIC_FIELDS.split(" "))
        out[f] = c[f];
    return out;
};
/** GET /campaigns/active?market=US */
const getActive = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { live, upcoming } = yield (0, campaigns_service_js_1.activeCampaigns)(String(req.query.market || "").toUpperCase());
        res.set("Cache-Control", "public, max-age=300");
        res.json({ live: live.map(pick), upcoming: upcoming.map(pick) });
    }
    catch (err) {
        res.status(500).json({ message: "Could not load campaigns." });
    }
});
exports.getActive = getActive;
/** Products for a campaign: keyword matches first, deals ahead, topped up from its categories. */
function campaignProducts(c_1) {
    return __awaiter(this, arguments, void 0, function* (c, { origin, sort, limit = 48, market } = {}) {
        var _a;
        const byWords = yield (0, productSearch_service_js_1.searchProducts)({ terms: c.keywords, origin, market, sort: sort || "deals", limit, count: false });
        let products = byWords.products;
        if (products.length < limit && ((_a = c.categories) === null || _a === void 0 ? void 0 : _a.length)) {
            const seen = new Set(products.map(p => String(p._id)));
            for (const category of c.categories) {
                if (products.length >= limit)
                    break;
                const more = yield (0, productSearch_service_js_1.searchProducts)({ category, origin, market, sort: sort || "deals", limit: 12, count: false });
                for (const p of more.products) {
                    if (!seen.has(String(p._id))) {
                        seen.add(String(p._id));
                        products.push(p);
                    }
                }
            }
        }
        return products.slice(0, limit);
    });
}
/** GET /campaigns/:key?origin=&sort=&limit= */
const getCampaign = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        yield (0, campaigns_service_js_1.ensureCampaignSeed)();
        const c = yield Campaign_model_js_1.default.findOne({ key: String(req.params.key).toLowerCase(), active: true }).lean();
        if (!c)
            return res.status(404).json({ message: "Campaign not found." });
        const products = yield campaignProducts(c, {
            origin: req.query.origin,
            market: (0, productMarket_js_1.requestMarket)(req),
            sort: req.query.sort,
            limit: Math.min(96, Number(req.query.limit) || 48),
        });
        res.json({ campaign: pick(c), products });
    }
    catch (err) {
        res.status(500).json({ message: "Could not load this campaign." });
    }
});
exports.getCampaign = getCampaign;
// ── admin ──────────────────────────────────────────────────────────────
const EDITABLE = [
    "name", "kind", "markets", "eventDate", "startsAt", "endsAt", "headline", "blurb", "greeting",
    "pushMessage", "dateNote", "keywords", "categories", "theme", "active",
];
const clean = body => {
    const out = {};
    for (const f of EDITABLE)
        if (body[f] !== undefined)
            out[f] = body[f];
    for (const f of ["keywords", "categories"]) {
        if (typeof out[f] === "string")
            out[f] = out[f].split(",").map(s => s.trim()).filter(Boolean);
    }
    return out;
};
const adminList = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    yield (0, campaigns_service_js_1.ensureCampaignSeed)({ force: req.query.refresh === "1" });
    const campaigns = yield Campaign_model_js_1.default.find({}).sort({ startsAt: 1 }).lean();
    res.json({ campaigns });
});
exports.adminList = adminList;
const adminCreate = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const body = clean(req.body || {});
        const key = String(req.body.key || body.name || "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
        if (!key || !body.name || !body.eventDate)
            return res.status(400).json({ message: "Name and event date are required." });
        const eventDate = new Date(body.eventDate);
        const campaign = yield Campaign_model_js_1.default.create(Object.assign(Object.assign({ startsAt: new Date(eventDate.getTime() - 10 * 864e5), endsAt: new Date(eventDate.getTime() + 864e5) }, body), { key, builtIn: false }));
        res.status(201).json({ campaign });
    }
    catch (err) {
        res.status(400).json({ message: err.code === 11000 ? "A campaign with that key exists." : err.message });
    }
});
exports.adminCreate = adminCreate;
const adminUpdate = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    if (!mongoose_1.default.isValidObjectId(req.params.id))
        return res.status(400).json({ message: "Invalid id." });
    const campaign = yield Campaign_model_js_1.default.findByIdAndUpdate(req.params.id, { $set: clean(req.body || {}) }, { new: true, runValidators: true });
    if (!campaign)
        return res.status(404).json({ message: "Not found." });
    res.json({ campaign });
});
exports.adminUpdate = adminUpdate;
const adminDelete = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    if (!mongoose_1.default.isValidObjectId(req.params.id))
        return res.status(400).json({ message: "Invalid id." });
    const c = yield Campaign_model_js_1.default.findById(req.params.id);
    if (!c)
        return res.status(404).json({ message: "Not found." });
    // built-ins come back on the next seed if deleted, so switch them off instead
    if (c.builtIn) {
        c.active = false;
        yield c.save();
    }
    else {
        yield c.deleteOne();
    }
    res.json({ success: true });
});
exports.adminDelete = adminDelete;
/** POST /campaigns/admin/:id/announce: push this campaign to deal-alert subscribers now. */
const adminAnnounce = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    if (!mongoose_1.default.isValidObjectId(req.params.id))
        return res.status(400).json({ message: "Invalid id." });
    const c = yield Campaign_model_js_1.default.findById(req.params.id);
    if (!c)
        return res.status(404).json({ message: "Not found." });
    const sent = yield (0, priceAlerts_service_js_1.announceCampaign)(c);
    c.announcedAt = new Date();
    yield c.save();
    res.json({ success: true, sent });
});
exports.adminAnnounce = adminAnnounce;
/** For a Vercel cron or uptime pinger: GET /campaigns/cron?secret= */
const cronTick = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const secret = process.env.CRON_SECRET;
    const given = ((_a = req.get("authorization")) === null || _a === void 0 ? void 0 : _a.replace(/^Bearer\s+/i, "")) || req.query.secret;
    if (!secret || given !== secret)
        return res.status(401).json({ message: "Unauthorized" });
    yield (0, campaigns_service_js_1.processCampaignAnnouncements)();
    res.json({ ok: true });
});
exports.cronTick = cronTick;
