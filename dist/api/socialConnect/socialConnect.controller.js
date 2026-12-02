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
exports.mediaProxy = exports.listTaggableProducts = exports.disconnect = exports.listMyVideos = exports.connectCallback = exports.startConnect = exports.listConnections = exports.ownerOf = void 0;
exports.accessTokenFor = accessTokenFor;
const crypto_1 = __importDefault(require("crypto"));
const SocialConnection_model_js_1 = __importDefault(require("../../models/SocialConnection.model.js"));
const credentialCrypto_js_1 = require("../../utils/credentialCrypto.js");
const charityAccess_js_1 = require("../../utils/charityAccess.js");
const adminRoles_js_1 = require("../../constants/adminRoles.js");
const Product_model_1 = __importDefault(require("../../models/Product.model"));
const socialVideoProviders_service_js_1 = require("../../services/socialVideoProviders.service.js");
const STATE_TTL_MS = 10 * 60 * 1000;
const frontend = () => (process.env.FRONTEND_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
/** Same owner rules as the gallery: charity staff act for their charity, any admin role is ADMIN. */
const ownerOf = (user) => {
    if ((0, charityAccess_js_1.isCharityAccountRole)(user.role))
        return { ownerId: (0, charityAccess_js_1.resolveCharityId)(user), ownerRole: "CHARITY" };
    if ((0, adminRoles_js_1.isAdminRole)(user.role))
        return { ownerId: user.userId, ownerRole: "ADMIN" };
    return { ownerId: user.userId, ownerRole: "USER" };
};
exports.ownerOf = ownerOf;
const safeReturnTo = (p) => (typeof p === "string" && p.startsWith("/") && !p.startsWith("//") ? p.slice(0, 300) : "/");
const withParam = (path, key, value) => `${frontend()}${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(value)}`;
const validProvider = (req, res) => {
    const p = req.params.provider;
    if (!socialVideoProviders_service_js_1.PROVIDERS.includes(p)) {
        res.status(404).json({ message: "Unknown platform." });
        return null;
    }
    return p;
};
/** GET /social-connect — which platforms are set up on the server and which this account has linked. */
const listConnections = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { ownerId, ownerRole } = (0, exports.ownerOf)(req.user);
        const rows = yield SocialConnection_model_js_1.default.find({ ownerId, ownerRole }).lean();
        res.json({
            providers: socialVideoProviders_service_js_1.PROVIDERS.map((provider) => {
                const c = rows.find((r) => r.provider === provider);
                return {
                    provider,
                    capabilities: socialVideoProviders_service_js_1.CAPABILITIES[provider],
                    configured: (0, socialVideoProviders_service_js_1.isConfigured)(provider),
                    connected: Boolean(c),
                    accountName: (c === null || c === void 0 ? void 0 : c.accountName) || "",
                    accountAvatar: (c === null || c === void 0 ? void 0 : c.accountAvatar) || "",
                    connectedAt: (c === null || c === void 0 ? void 0 : c.createdAt) || null,
                };
            }),
        });
    }
    catch (e) {
        res.status(500).json({ message: "Could not load connected accounts." });
    }
});
exports.listConnections = listConnections;
/** GET /social-connect/:provider/start?returnTo=/path — returns the platform sign-in URL. */
const startConnect = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const provider = validProvider(req, res);
    if (!provider)
        return;
    if (!(0, socialVideoProviders_service_js_1.isConfigured)(provider)) {
        return res.status(503).json({ message: `${provider} isn't set up on Angelpage yet. Paste a link instead.` });
    }
    const { ownerId, ownerRole } = (0, exports.ownerOf)(req.user);
    const verifier = crypto_1.default.randomBytes(32).toString("base64url");
    const challenge = crypto_1.default.createHash("sha256").update(verifier).digest("base64url");
    // encrypted, so the PKCE verifier and owner never appear in clear in the redirect
    const state = (0, credentialCrypto_js_1.encryptSecret)(JSON.stringify({
        o: String(ownerId),
        r: ownerRole,
        p: provider,
        v: verifier,
        t: safeReturnTo(req.query.returnTo),
        e: Date.now() + STATE_TTL_MS,
        n: crypto_1.default.randomBytes(8).toString("hex"),
    })).replace(/:/g, ".");
    res.json({ url: (0, socialVideoProviders_service_js_1.authorizeUrl)(provider, state, challenge) });
});
exports.startConnect = startConnect;
/** GET /social-connect/:provider/callback — platform redirects here; we store the link and bounce back to the dashboard. */
const connectCallback = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const provider = socialVideoProviders_service_js_1.PROVIDERS.includes(req.params.provider) ? req.params.provider : null;
    let returnTo = "/";
    try {
        if (!provider)
            throw new Error("Unknown platform.");
        let st;
        try {
            st = JSON.parse((0, credentialCrypto_js_1.decryptSecret)(String(req.query.state || "").replace(/\./g, ":")));
        }
        catch (_a) {
            throw new Error("That sign-in link has expired. Try connecting again.");
        }
        returnTo = st.t || "/";
        if (st.p !== provider || Date.now() > st.e)
            throw new Error("That sign-in link has expired. Try connecting again.");
        if (req.query.error)
            throw new Error(String(req.query.error_description || req.query.error_reason || "You cancelled the sign-in."));
        if (!req.query.code)
            throw new Error("No authorisation code was returned.");
        const t = yield (0, socialVideoProviders_service_js_1.exchangeCode)(provider, String(req.query.code).replace(/#_$/, ""), st.v);
        yield SocialConnection_model_js_1.default.findOneAndUpdate({ ownerId: st.o, ownerRole: st.r, provider }, Object.assign(Object.assign({ ownerId: st.o, ownerRole: st.r, provider, accountId: t.accountId, accountName: t.accountName, accountAvatar: t.accountAvatar, accessTokenEncrypted: (0, credentialCrypto_js_1.encryptSecret)(t.accessToken) }, (t.refreshToken ? { refreshTokenEncrypted: (0, credentialCrypto_js_1.encryptSecret)(t.refreshToken) } : {})), { expiresAt: t.expiresIn ? new Date(Date.now() + Number(t.expiresIn) * 1000) : undefined, scopes: t.scopes, meta: t.meta || {} }), { upsert: true, new: true, setDefaultsOnInsert: true });
        res.redirect(withParam(returnTo, "connected", provider));
    }
    catch (e) {
        console.error("social connect callback:", provider, e.message);
        res.redirect(withParam(returnTo, "connect_error", e.message.slice(0, 160)));
    }
});
exports.connectCallback = connectCallback;
/** Fresh access token for a connection, refreshing it when it is close to expiry. */
function accessTokenFor(owner, provider) {
    return __awaiter(this, void 0, void 0, function* () {
        const c = yield SocialConnection_model_js_1.default.findOne(Object.assign(Object.assign({}, owner), { provider })).select("+accessTokenEncrypted +refreshTokenEncrypted");
        if (!c) {
            const err = new Error(`Connect your ${provider} account first.`);
            err.status = 400;
            throw err;
        }
        let access = (0, credentialCrypto_js_1.decryptSecret)(c.accessTokenEncrypted);
        const soon = c.expiresAt && c.expiresAt.getTime() - Date.now() < 5 * 60 * 1000;
        if (soon) {
            const refresh = (0, credentialCrypto_js_1.decryptSecret)(c.refreshTokenEncrypted);
            if (!refresh && provider !== "instagram") {
                const err = new Error(`Your ${provider} connection expired. Connect it again.`);
                err.status = 401;
                throw err;
            }
            const t = yield (0, socialVideoProviders_service_js_1.refreshToken)(provider, refresh, access);
            access = t.accessToken;
            c.accessTokenEncrypted = (0, credentialCrypto_js_1.encryptSecret)(t.accessToken);
            if (t.refreshToken)
                c.refreshTokenEncrypted = (0, credentialCrypto_js_1.encryptSecret)(t.refreshToken);
            if (t.expiresIn)
                c.expiresAt = new Date(Date.now() + Number(t.expiresIn) * 1000);
            yield c.save();
        }
        return access;
    });
}
/** GET /social-connect/:provider/videos?cursor= — the creator's own videos to pick from. */
const listMyVideos = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const provider = validProvider(req, res);
    if (!provider)
        return;
    if (!socialVideoProviders_service_js_1.IMPORT_PROVIDERS.includes(provider))
        return res.status(400).json({ message: "Videos can't be imported from this platform." });
    try {
        const token = yield accessTokenFor((0, exports.ownerOf)(req.user), provider);
        res.json(yield (0, socialVideoProviders_service_js_1.listVideos)(provider, token, { cursor: req.query.cursor ? String(req.query.cursor) : undefined }));
    }
    catch (e) {
        res.status(e.status || 502).json({ message: e.message || `Could not load your ${provider} videos.` });
    }
});
exports.listMyVideos = listMyVideos;
/** DELETE /social-connect/:provider */
const disconnect = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const provider = validProvider(req, res);
    if (!provider)
        return;
    yield SocialConnection_model_js_1.default.deleteOne(Object.assign(Object.assign({}, (0, exports.ownerOf)(req.user)), { provider }));
    res.json({ success: true });
});
exports.disconnect = disconnect;
/** GET /social-connect/my-products?q= — listings this account can tag on a reel (admins: any live listing). */
const listTaggableProducts = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { ownerId } = (0, exports.ownerOf)(req.user);
        const q = String(req.query.q || "").trim().slice(0, 80);
        const filter = (0, adminRoles_js_1.isAdminRole)(req.user.role)
            ? { status: "LIVE", isArchived: false }
            : { $or: [{ seller: ownerId }, { charity: ownerId }], isArchived: false, status: { $in: ["LIVE", "PENDING_REVIEW", "DRAFT"] } };
        if (q)
            filter.name = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
        const items = yield Product_model_1.default.find(filter).select("name price images status slug").sort({ createdAt: -1 }).limit(60).lean();
        res.json({
            items: items.map((p) => { var _a, _b; return ({ _id: p._id, name: p.name, price: p.price, status: p.status, slug: p.slug, image: ((_b = (_a = p.images) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.url) || "" }); }),
        });
    }
    catch (e) {
        res.status(500).json({ message: "Could not load your listings." });
    }
});
exports.listTaggableProducts = listTaggableProducts;
/**
 * GET /social-connect/media?u=<cloudinary url> — public pass-through so TikTok
 * can pull product photos from a domain verified in its developer portal.
 * Only our own Cloudinary assets are served.
 */
const mediaProxy = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const u = new URL(String(req.query.u || ""));
        const cloud = (process.env.CLOUDINARY_CLOUD_NAME || "").trim();
        const ok = u.protocol === "https:" && u.hostname === "res.cloudinary.com" && (!cloud || u.pathname.startsWith(`/${cloud}/`));
        if (!ok)
            return res.status(400).end();
        const r = yield fetch(u.toString());
        if (!r.ok)
            return res.status(r.status).end();
        const type = r.headers.get("content-type") || "";
        if (!/^(image|video)\//.test(type))
            return res.status(415).end();
        res.setHeader("Content-Type", type);
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.send(Buffer.from(yield r.arrayBuffer()));
    }
    catch (_a) {
        res.status(400).end();
    }
});
exports.mediaProxy = mediaProxy;
