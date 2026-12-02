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
exports.verifyIdToken = verifyIdToken;
/**
 * Verifies identity tokens from Sign in with Apple and Google Sign-In (iOS).
 * Keys come from the providers' public JWKS and are cached for an hour.
 *
 *   APPLE_AUDIENCES   comma-separated: your iOS bundle id (and Services ID if used)
 *   GOOGLE_AUDIENCES  comma-separated: Google OAuth client IDs (iOS + web)
 */
const node_crypto_1 = __importDefault(require("node:crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const PROVIDERS = {
    apple: {
        jwks: "https://appleid.apple.com/auth/keys",
        issuers: ["https://appleid.apple.com"],
        audiences: () => (process.env.APPLE_AUDIENCES || process.env.APNS_BUNDLE_ID || "").split(",").map(s => s.trim()).filter(Boolean),
    },
    google: {
        jwks: "https://www.googleapis.com/oauth2/v3/certs",
        issuers: ["https://accounts.google.com", "accounts.google.com"],
        audiences: () => (process.env.GOOGLE_AUDIENCES || process.env.GOOGLE_CLIENT_ID || "").split(",").map(s => s.trim()).filter(Boolean),
    },
};
const cache = {};
const keysFor = (provider) => __awaiter(void 0, void 0, void 0, function* () {
    const c = cache[provider];
    if (c && Date.now() - c.at < 60 * 60 * 1000)
        return c.keys;
    const res = yield fetch(PROVIDERS[provider].jwks);
    if (!res.ok)
        throw new Error(`Could not load ${provider} keys`);
    const { keys = [] } = yield res.json();
    cache[provider] = { keys, at: Date.now() };
    return keys;
});
/**
 * @returns {Promise<{ email: string, providerId: string, emailVerified: boolean, name?: string, picture?: string }>}
 */
function verifyIdToken(provider, idToken) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const p = PROVIDERS[provider];
        if (!p)
            throw new Error("Unsupported provider");
        const audiences = p.audiences();
        if (!audiences.length)
            throw new Error(`${provider} sign-in is not configured`);
        const decoded = jsonwebtoken_1.default.decode(idToken, { complete: true });
        if (!((_a = decoded === null || decoded === void 0 ? void 0 : decoded.header) === null || _a === void 0 ? void 0 : _a.kid))
            throw new Error("Malformed identity token");
        let jwk = (yield keysFor(provider)).find(k => k.kid === decoded.header.kid);
        if (!jwk) {
            delete cache[provider]; // keys rotated
            jwk = (yield keysFor(provider)).find(k => k.kid === decoded.header.kid);
        }
        if (!jwk)
            throw new Error("Unknown signing key");
        const key = node_crypto_1.default.createPublicKey({ key: jwk, format: "jwk" });
        const claims = jsonwebtoken_1.default.verify(idToken, key, { algorithms: ["RS256"], issuer: p.issuers, audience: audiences });
        const emailVerified = claims.email_verified === true || claims.email_verified === "true";
        if (!claims.email)
            throw new Error("Identity token has no email");
        if (!emailVerified)
            throw new Error("Email not verified with provider");
        return { email: String(claims.email).toLowerCase(), providerId: String(claims.sub), emailVerified, name: claims.name, picture: claims.picture };
    });
}
