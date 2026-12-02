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
exports.decryptSecret = exports.encryptSecret = exports.maskEmail = exports.MFA_SELECT = exports.sixDigits = exports.currentStep = exports.MFA_LOCK_MS = exports.MFA_MAX_ATTEMPTS = void 0;
exports.base32Encode = base32Encode;
exports.base32Decode = base32Decode;
exports.hotp = hotp;
exports.verifyTotp = verifyTotp;
exports.newTotpSecret = newTotpSecret;
exports.otpauthUrl = otpauthUrl;
exports.newRecoveryCodes = newRecoveryCodes;
exports.lockState = lockState;
exports.sendEmailCode = sendEmailCode;
exports.checkCode = checkCode;
exports.issueChallenge = issueChallenge;
exports.readChallenge = readChallenge;
/**
 * Two-step sign-in for every account type.
 *
 *   totp   authenticator app (Google Authenticator, Microsoft Authenticator,
 *          1Password, Authy...): RFC 6238, SHA-1, 6 digits, 30 s, ±1 step,
 *          a used step can't be replayed
 *   email  a 6-digit code emailed for each sign-in (10 minutes)
 *   recovery  10 single-use codes shown once when two-step is turned on
 *
 * After 5 wrong codes the account's two-step check locks for 15 minutes.
 * No third-party dependency: only node:crypto.
 */
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const jwtSecret_js_1 = require("../config/jwtSecret.js");
const credentialCrypto_js_1 = require("../utils/credentialCrypto.js");
Object.defineProperty(exports, "encryptSecret", { enumerable: true, get: function () { return credentialCrypto_js_1.encryptSecret; } });
Object.defineProperty(exports, "decryptSecret", { enumerable: true, get: function () { return credentialCrypto_js_1.decryptSecret; } });
const email_1 = require("../utils/email");
exports.MFA_MAX_ATTEMPTS = 5;
exports.MFA_LOCK_MS = 15 * 60 * 1000;
const EMAIL_CODE_TTL_MS = 10 * 60 * 1000;
const CHALLENGE_TTL = "10m";
const ISSUER = () => process.env.MFA_ISSUER || "Angelpage";
/* ---------------- base32 (RFC 4648, no padding) ---------------- */
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Encode(buf) {
    let bits = 0;
    let value = 0;
    let out = "";
    for (const byte of buf) {
        value = (value << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            out += B32[(value >>> (bits - 5)) & 31];
            bits -= 5;
        }
    }
    if (bits > 0)
        out += B32[(value << (5 - bits)) & 31];
    return out;
}
function base32Decode(str) {
    const clean = String(str).toUpperCase().replace(/[^A-Z2-7]/g, "");
    let bits = 0;
    let value = 0;
    const out = [];
    for (const ch of clean) {
        value = (value << 5) | B32.indexOf(ch);
        bits += 5;
        if (bits >= 8) {
            out.push((value >>> (bits - 8)) & 255);
            bits -= 8;
        }
    }
    return Buffer.from(out);
}
/* ---------------- TOTP ---------------- */
function hotp(secretBuf, counter, digits = 6) {
    const msg = Buffer.alloc(8);
    msg.writeBigUInt64BE(BigInt(counter));
    const h = crypto_1.default.createHmac("sha1", secretBuf).update(msg).digest();
    const off = h[h.length - 1] & 0xf;
    const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
    return String(bin % Math.pow(10, digits)).padStart(digits, "0");
}
const currentStep = (now = Date.now()) => Math.floor(now / 1000 / 30);
exports.currentStep = currentStep;
/** Returns the matching time step, or null. Accepts the previous, current and next step. */
function verifyTotp(secretB32, code, { now = Date.now(), lastStep } = {}) {
    const c = String(code || "").replace(/\s/g, "");
    if (!/^\d{6}$/.test(c))
        return null;
    const secret = base32Decode(secretB32);
    const step = (0, exports.currentStep)(now);
    for (const s of [step - 1, step, step + 1]) {
        if (lastStep != null && s <= lastStep)
            continue; // replay
        const expected = hotp(secret, s);
        if (crypto_1.default.timingSafeEqual(Buffer.from(expected), Buffer.from(c)))
            return s;
    }
    return null;
}
function newTotpSecret() {
    return base32Encode(crypto_1.default.randomBytes(20)); // 160 bits, as RFC 4226 recommends
}
function otpauthUrl(secretB32, accountLabel) {
    const label = encodeURIComponent(`${ISSUER()}:${accountLabel}`);
    const q = new URLSearchParams({ secret: secretB32, issuer: ISSUER(), algorithm: "SHA1", digits: "6", period: "30" });
    return `otpauth://totp/${label}?${q}`;
}
/* ---------------- codes ---------------- */
const sha256 = (s) => crypto_1.default.createHash("sha256").update(String(s)).digest("hex");
const safeEqualHex = (a, b) => {
    if (!a || !b || a.length !== b.length)
        return false;
    return crypto_1.default.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
};
const sixDigits = () => String(crypto_1.default.randomInt(0, 1000000)).padStart(6, "0");
exports.sixDigits = sixDigits;
/** 10 codes like "7KQ4-M2XD", returned in clear once; only hashes are stored. */
function newRecoveryCodes(n = 10) {
    const codes = Array.from({ length: n }, () => {
        const raw = base32Encode(crypto_1.default.randomBytes(5)).slice(0, 8);
        return `${raw.slice(0, 4)}-${raw.slice(4)}`;
    });
    return { codes, hashes: codes.map((c) => sha256(c.replace("-", ""))) };
}
/* ---------------- account helpers (the doc must be loaded with the +mfa.* fields) ---------------- */
exports.MFA_SELECT = "+mfa.totpSecretEncrypted +mfa.pendingTotpSecretEncrypted +mfa.lastTotpStep +mfa.recoveryCodeHashes +mfa.emailCodeHash +mfa.emailCodeExpiresAt +mfa.emailCodePurpose +mfa.failedAttempts +mfa.lockedUntil";
function lockState(user) {
    var _a;
    const until = (_a = user.mfa) === null || _a === void 0 ? void 0 : _a.lockedUntil;
    return until && until.getTime() > Date.now() ? until : null;
}
function recordFailure(user) {
    return __awaiter(this, void 0, void 0, function* () {
        user.mfa.failedAttempts = (user.mfa.failedAttempts || 0) + 1;
        if (user.mfa.failedAttempts >= exports.MFA_MAX_ATTEMPTS) {
            user.mfa.lockedUntil = new Date(Date.now() + exports.MFA_LOCK_MS);
            user.mfa.failedAttempts = 0;
        }
        user.markModified("mfa");
        yield user.save();
    });
}
function recordSuccess(user) {
    return __awaiter(this, void 0, void 0, function* () {
        user.mfa.failedAttempts = 0;
        user.mfa.lockedUntil = undefined;
        user.markModified("mfa");
    });
}
/** Email a fresh 6-digit code. purpose: "login" | "enable" | "manage" */
function sendEmailCode(user, purpose) {
    return __awaiter(this, void 0, void 0, function* () {
        const code = (0, exports.sixDigits)();
        user.mfa = user.mfa || {};
        user.mfa.emailCodeHash = sha256(`${user._id}:${purpose}:${code}`);
        user.mfa.emailCodeExpiresAt = new Date(Date.now() + EMAIL_CODE_TTL_MS);
        user.mfa.emailCodePurpose = purpose;
        user.markModified("mfa");
        yield user.save();
        const first = user.firstName || user.charityName || "there";
        yield (0, email_1.sendEmail)({
            to: user.email,
            subject: `${code} is your Angelpage security code`,
            text: `Hello ${first},\n\nYour Angelpage security code is ${code}. It expires in 10 minutes.\n\nIf you didn't try to sign in or change your security settings, change your password now.`,
            html: `<p>Hello ${first},</p><p>Your Angelpage security code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:16px 0">${code}</p><p>It expires in 10 minutes.</p><p style="color:#6b686e">If you didn't try to sign in or change your security settings, change your password now.</p>`,
        });
        return true;
    });
}
/**
 * Check a code against the account. kind: "totp" | "email" | "recovery" | "any".
 * "any" tries the account's method, then recovery codes.
 * Returns { ok, used, error?, lockedUntil? }. Saves the account.
 */
function checkCode(user_1, code_1) {
    return __awaiter(this, arguments, void 0, function* (user, code, { kind = "any", purpose = "login", secretOverride } = {}) {
        var _a, _b, _c, _d;
        const locked = lockState(user);
        if (locked)
            return { ok: false, error: "Too many wrong codes. Try again in 15 minutes.", lockedUntil: locked };
        const raw = String(code || "").trim();
        const tryTotp = (kind === "totp" || kind === "any") && (secretOverride || ((_a = user.mfa) === null || _a === void 0 ? void 0 : _a.totpSecretEncrypted));
        const tryEmail = (kind === "email" || kind === "any") && ((_b = user.mfa) === null || _b === void 0 ? void 0 : _b.emailCodeHash);
        const tryRecovery = (kind === "recovery" || kind === "any") && ((_d = (_c = user.mfa) === null || _c === void 0 ? void 0 : _c.recoveryCodeHashes) === null || _d === void 0 ? void 0 : _d.length);
        if (tryTotp && /^\d{6}$/.test(raw.replace(/\s/g, ""))) {
            const secret = secretOverride || (0, credentialCrypto_js_1.decryptSecret)(user.mfa.totpSecretEncrypted);
            const step = verifyTotp(secret, raw, { lastStep: user.mfa.lastTotpStep });
            if (step != null) {
                user.mfa.lastTotpStep = step;
                yield recordSuccess(user);
                yield user.save();
                return { ok: true, used: "totp" };
            }
        }
        if (tryEmail && /^\d{6}$/.test(raw)) {
            const fresh = user.mfa.emailCodeExpiresAt && user.mfa.emailCodeExpiresAt.getTime() > Date.now();
            if (fresh && user.mfa.emailCodePurpose === purpose && safeEqualHex(user.mfa.emailCodeHash, sha256(`${user._id}:${purpose}:${raw}`))) {
                user.mfa.emailCodeHash = undefined;
                user.mfa.emailCodeExpiresAt = undefined;
                user.mfa.emailCodePurpose = undefined;
                yield recordSuccess(user);
                yield user.save();
                return { ok: true, used: "email" };
            }
        }
        if (tryRecovery) {
            const h = sha256(raw.toUpperCase().replace(/[^A-Z2-7]/g, ""));
            const idx = user.mfa.recoveryCodeHashes.findIndex((x) => safeEqualHex(x, h));
            if (idx >= 0) {
                user.mfa.recoveryCodeHashes.splice(idx, 1);
                yield recordSuccess(user);
                yield user.save();
                return { ok: true, used: "recovery", recoveryCodesLeft: user.mfa.recoveryCodeHashes.length };
            }
        }
        yield recordFailure(user);
        return { ok: false, error: "That code isn't right. Check it and try again." };
    });
}
/* ---------------- sign-in challenge ---------------- */
/** Short-lived token proving the password step passed; exchanged for real tokens with a code. */
function issueChallenge(user, { charityId } = {}) {
    return jsonwebtoken_1.default.sign(Object.assign({ type: "mfa_challenge", userId: String(user._id), role: user.role, tv: user.tokenVersion || 0 }, (charityId ? { charityId } : {})), jwtSecret_js_1.JWT_SECRET, { expiresIn: CHALLENGE_TTL });
}
function readChallenge(token) {
    const d = jsonwebtoken_1.default.verify(String(token || ""), jwtSecret_js_1.JWT_SECRET);
    if (d.type !== "mfa_challenge")
        throw new Error("Not a sign-in challenge.");
    return d;
}
const maskEmail = (email = "") => {
    const [u, d] = String(email).split("@");
    if (!d)
        return "";
    return `${u.slice(0, 2)}${"•".repeat(Math.max(1, Math.min(6, u.length - 2)))}@${d}`;
};
exports.maskEmail = maskEmail;
