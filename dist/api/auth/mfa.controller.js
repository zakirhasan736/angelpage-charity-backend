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
Object.defineProperty(exports, "__esModule", { value: true });
exports.revokeOtherSessions = exports.regenerateRecoveryCodes = exports.disableMfa = exports.confirmEmailSetup = exports.sendManageEmailCode = exports.confirmTotpSetup = exports.startTotpSetup = exports.getMfaStatus = exports.resendChallengeEmail = exports.verifyChallenge = exports.adminMustUseMfa = void 0;
const adminRoles_js_1 = require("../../constants/adminRoles.js");
const qr_js_1 = require("../../utils/qr.js");
const auth_controller_js_1 = require("./auth.controller.js");
const mfa_service_js_1 = require("../../services/mfa.service.js");
const loadAccount = (role, id) => __awaiter(void 0, void 0, void 0, function* () {
    const Model = (0, auth_controller_js_1.modelForRole)(role);
    return Model ? Model.findById(id).select(mfa_service_js_1.MFA_SELECT) : null;
});
const me = (req) => loadAccount(req.user.role, req.user.userId);
const status = (user) => {
    var _a, _b, _c, _d, _e;
    return ({
        enabled: Boolean((_a = user.mfa) === null || _a === void 0 ? void 0 : _a.enabled),
        method: ((_b = user.mfa) === null || _b === void 0 ? void 0 : _b.enabled) ? user.mfa.method : null,
        enabledAt: ((_c = user.mfa) === null || _c === void 0 ? void 0 : _c.enabledAt) || null,
        recoveryCodesLeft: ((_e = (_d = user.mfa) === null || _d === void 0 ? void 0 : _d.recoveryCodeHashes) === null || _e === void 0 ? void 0 : _e.length) || 0,
        email: (0, mfa_service_js_1.maskEmail)(user.email),
        required: (0, exports.adminMustUseMfa)(user.role),
    });
};
const adminMustUseMfa = (role) => process.env.ADMIN_MFA_REQUIRED === "true" && (0, adminRoles_js_1.isAdminRole)(role);
exports.adminMustUseMfa = adminMustUseMfa;
/* ---------------- sign-in (no session yet) ---------------- */
/** POST /auth/mfa/verify { mfaToken, code, method?: "totp"|"email"|"recovery" } → session */
const verifyChallenge = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const { mfaToken, code, method } = req.body || {};
        let ch;
        try {
            ch = (0, mfa_service_js_1.readChallenge)(mfaToken);
        }
        catch (_b) {
            return res.status(401).json({ message: "That sign-in has expired. Please sign in again." });
        }
        const user = yield loadAccount(ch.role, ch.userId);
        if (!user || (user.tokenVersion || 0) !== (ch.tv || 0) || !((_a = user.mfa) === null || _a === void 0 ? void 0 : _a.enabled)) {
            return res.status(401).json({ message: "Please sign in again." });
        }
        if (ch.role === "CHARITY_STAFF" && user.active === false) {
            return res.status(403).json({ message: "This staff account is turned off." });
        }
        const kind = method === "recovery" ? "recovery" : method === "email" || method === "totp" ? method : "any";
        const r = yield (0, mfa_service_js_1.checkCode)(user, code, { kind, purpose: "login" });
        if (!r.ok)
            return res.status(r.lockedUntil ? 429 : 400).json({ message: r.error });
        return res.status(200).json(Object.assign(Object.assign({ message: "Login successful" }, (0, auth_controller_js_1.issueSession)(user, ch.charityId, { mfa: true })), (r.used === "recovery" ? { recoveryCodesLeft: r.recoveryCodesLeft } : {})));
    }
    catch (e) {
        console.error("mfa verify:", e.message);
        res.status(500).json({ message: "Could not check the code." });
    }
});
exports.verifyChallenge = verifyChallenge;
/** POST /auth/mfa/resend { mfaToken } → emails a new login code (email method only) */
const resendChallengeEmail = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    try {
        const ch = (0, mfa_service_js_1.readChallenge)((_a = req.body) === null || _a === void 0 ? void 0 : _a.mfaToken);
        const user = yield loadAccount(ch.role, ch.userId);
        if (!((_b = user === null || user === void 0 ? void 0 : user.mfa) === null || _b === void 0 ? void 0 : _b.enabled) || user.mfa.method !== "email")
            return res.status(400).json({ message: "Use your authenticator app or a recovery code." });
        if ((0, mfa_service_js_1.lockState)(user))
            return res.status(429).json({ message: "Too many wrong codes. Try again in 15 minutes." });
        yield (0, mfa_service_js_1.sendEmailCode)(user, "login");
        res.json({ message: `We sent a new code to ${(0, mfa_service_js_1.maskEmail)(user.email)}.` });
    }
    catch (_c) {
        res.status(401).json({ message: "That sign-in has expired. Please sign in again." });
    }
});
exports.resendChallengeEmail = resendChallengeEmail;
/* ---------------- managing two-step (signed in) ---------------- */
/** GET /auth/mfa */
const getMfaStatus = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const user = yield me(req);
    if (!user)
        return res.status(404).json({ message: "Account not found." });
    res.json(status(user));
});
exports.getMfaStatus = getMfaStatus;
/** POST /auth/mfa/totp/setup → { secret, otpauthUrl } (not active until confirmed) */
const startTotpSetup = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const user = yield me(req);
    if (!user)
        return res.status(404).json({ message: "Account not found." });
    if ((_a = user.mfa) === null || _a === void 0 ? void 0 : _a.enabled)
        return res.status(400).json({ message: "Turn off two-step first to switch method." });
    const secret = (0, mfa_service_js_1.newTotpSecret)();
    user.mfa.pendingTotpSecretEncrypted = (0, mfa_service_js_1.encryptSecret)(secret);
    user.markModified("mfa");
    yield user.save();
    const url = (0, mfa_service_js_1.otpauthUrl)(secret, user.email);
    res.json({ secret: secret.replace(/(.{4})/g, "$1 ").trim(), otpauthUrl: url, qrCode: (0, qr_js_1.qrDataUrl)(url) });
});
exports.startTotpSetup = startTotpSetup;
const turnOn = (user, method) => __awaiter(void 0, void 0, void 0, function* () {
    const { codes, hashes } = (0, mfa_service_js_1.newRecoveryCodes)();
    user.mfa.enabled = true;
    user.mfa.method = method;
    user.mfa.enabledAt = new Date();
    user.mfa.recoveryCodeHashes = hashes;
    user.markModified("mfa");
    yield user.save();
    return codes;
});
/** POST /auth/mfa/totp/enable { code } → { recoveryCodes } */
const confirmTotpSetup = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const user = yield me(req);
    if (!((_a = user === null || user === void 0 ? void 0 : user.mfa) === null || _a === void 0 ? void 0 : _a.pendingTotpSecretEncrypted))
        return res.status(400).json({ message: "Start the set-up again." });
    const pending = (0, mfa_service_js_1.decryptSecret)(user.mfa.pendingTotpSecretEncrypted);
    const r = yield (0, mfa_service_js_1.checkCode)(user, (_b = req.body) === null || _b === void 0 ? void 0 : _b.code, { kind: "totp", secretOverride: pending });
    if (!r.ok)
        return res.status(r.lockedUntil ? 429 : 400).json({ message: r.error });
    user.mfa.totpSecretEncrypted = user.mfa.pendingTotpSecretEncrypted;
    user.mfa.pendingTotpSecretEncrypted = undefined;
    const codes = yield turnOn(user, "totp");
    res.json(Object.assign(Object.assign({ message: "Two-step sign-in is on.", recoveryCodes: codes }, status(user)), { session: (0, auth_controller_js_1.issueSession)(user, req.user.charityId, { mfa: true }) }));
});
exports.confirmTotpSetup = confirmTotpSetup;
/** POST /auth/mfa/email/send { purpose: "enable" | "manage" } → emails a code */
const sendManageEmailCode = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const user = yield me(req);
    if (!user)
        return res.status(404).json({ message: "Account not found." });
    if ((0, mfa_service_js_1.lockState)(user))
        return res.status(429).json({ message: "Too many wrong codes. Try again in 15 minutes." });
    const purpose = ((_a = req.body) === null || _a === void 0 ? void 0 : _a.purpose) === "enable" ? "enable" : "manage";
    if (purpose === "enable" && ((_b = user.mfa) === null || _b === void 0 ? void 0 : _b.enabled))
        return res.status(400).json({ message: "Two-step is already on." });
    yield (0, mfa_service_js_1.sendEmailCode)(user, purpose);
    res.json({ message: `We sent a 6-digit code to ${(0, mfa_service_js_1.maskEmail)(user.email)}.` });
});
exports.sendManageEmailCode = sendManageEmailCode;
/** POST /auth/mfa/email/enable { code } → { recoveryCodes } */
const confirmEmailSetup = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const user = yield me(req);
    if (!user)
        return res.status(404).json({ message: "Account not found." });
    if ((_a = user.mfa) === null || _a === void 0 ? void 0 : _a.enabled)
        return res.status(400).json({ message: "Two-step is already on." });
    const r = yield (0, mfa_service_js_1.checkCode)(user, (_b = req.body) === null || _b === void 0 ? void 0 : _b.code, { kind: "email", purpose: "enable" });
    if (!r.ok)
        return res.status(r.lockedUntil ? 429 : 400).json({ message: r.error });
    const codes = yield turnOn(user, "email");
    res.json(Object.assign(Object.assign({ message: "Two-step sign-in is on.", recoveryCodes: codes }, status(user)), { session: (0, auth_controller_js_1.issueSession)(user, req.user.charityId, { mfa: true }) }));
});
exports.confirmEmailSetup = confirmEmailSetup;
/** Prove it's you: authenticator code, emailed "manage" code, or a recovery code. */
const stepUp = (user, code) => (0, mfa_service_js_1.checkCode)(user, code, { kind: "any", purpose: "manage" });
/** POST /auth/mfa/disable { code } */
const disableMfa = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const user = yield me(req);
    if (!((_a = user === null || user === void 0 ? void 0 : user.mfa) === null || _a === void 0 ? void 0 : _a.enabled))
        return res.status(400).json({ message: "Two-step isn't on." });
    if ((0, exports.adminMustUseMfa)(user.role))
        return res.status(403).json({ message: "Admins must keep two-step sign-in on." });
    const r = yield stepUp(user, (_b = req.body) === null || _b === void 0 ? void 0 : _b.code);
    if (!r.ok)
        return res.status(r.lockedUntil ? 429 : 400).json({ message: r.error });
    user.mfa = { enabled: false };
    user.markModified("mfa");
    yield user.save();
    res.json(Object.assign({ message: "Two-step sign-in is off." }, status(user)));
});
exports.disableMfa = disableMfa;
/** POST /auth/mfa/recovery-codes { code } → new codes (old ones stop working) */
const regenerateRecoveryCodes = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const user = yield me(req);
    if (!((_a = user === null || user === void 0 ? void 0 : user.mfa) === null || _a === void 0 ? void 0 : _a.enabled))
        return res.status(400).json({ message: "Two-step isn't on." });
    const r = yield stepUp(user, (_b = req.body) === null || _b === void 0 ? void 0 : _b.code);
    if (!r.ok)
        return res.status(r.lockedUntil ? 429 : 400).json({ message: r.error });
    const { codes, hashes } = (0, mfa_service_js_1.newRecoveryCodes)();
    user.mfa.recoveryCodeHashes = hashes;
    user.markModified("mfa");
    yield user.save();
    res.json(Object.assign({ recoveryCodes: codes }, status(user)));
});
exports.regenerateRecoveryCodes = regenerateRecoveryCodes;
/** POST /auth/sessions/revoke — sign out every other device (bumps tokenVersion) */
const revokeOtherSessions = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const user = yield me(req);
    if (!user)
        return res.status(404).json({ message: "Account not found." });
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    yield user.save();
    res.json(Object.assign({ message: "Signed out on every other device." }, (0, auth_controller_js_1.issueSession)(user, req.user.charityId, { mfa: Boolean(req.user.mfa) })));
});
exports.revokeOtherSessions = revokeOtherSessions;
