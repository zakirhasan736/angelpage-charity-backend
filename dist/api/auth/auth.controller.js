"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.claimGuestOrders = exports.mobileSocialLogin = exports.oauthLogin = exports.refreshAccessToken = exports.checkToken = exports.fetchCharityProfile = exports.fetchUserProfile = exports.deleteAccount = exports.resetPassword = exports.requestPasswordReset = exports.loginUser = exports.resendVerificationEmail = exports.verifyEmail = exports.registerUser = exports.issueSession = exports.modelForRole = void 0;
// import { Request, Response } from "express";
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const User_model_1 = __importDefault(require("../../models/User.model"));
const Charity_model_1 = __importDefault(require("../../models/Charity.model"));
const CharityStaff_model_1 = __importDefault(require("../../models/CharityStaff.model"));
const adminPermissions_js_1 = require("../../constants/adminPermissions.js");
const charityPermissions_js_1 = require("../../constants/charityPermissions.js");
const Admin_model_1 = __importDefault(require("../../models/Admin.model"));
const LoginActivity_model_1 = __importDefault(require("../../models/LoginActivity.model"));
const email_1 = require("../../utils/email");
const adminRoles_js_1 = require("../../constants/adminRoles.js");
const marketingJourneys_service_js_1 = require("../../services/marketingJourneys.service.js");
const guestOrderLink_service_js_1 = require("../../services/guestOrderLink.service.js");
const jwtSecret_js_1 = require("../../config/jwtSecret.js");
const idTokenVerify_service_js_1 = require("../../services/idTokenVerify.service.js");
const crypto_1 = __importDefault(require("crypto"));
const accountSecurity_js_1 = require("../../models/plugins/accountSecurity.js");
const mfa_service_js_1 = require("../../services/mfa.service.js");
const ACCESS_TOKEN_EXPIRY = process.env.ACCESS_TOKEN_EXPIRY || "30m";
const REFRESH_TOKEN_EXPIRY = process.env.REFRESH_TOKEN_EXPIRY || "7d";
/** Account model for a token role. */
const modelForRole = (role) => {
    if (role === "USER")
        return User_model_1.default;
    if (role === "CHARITY")
        return Charity_model_1.default;
    if (role === "CHARITY_STAFF")
        return CharityStaff_model_1.default;
    if ((0, adminRoles_js_1.isAdminRole)(role))
        return Admin_model_1.default;
    return null;
};
exports.modelForRole = modelForRole;
const generateAccessToken = (userId, role, extra = {}) => jsonwebtoken_1.default.sign(Object.assign({ userId, role, type: "access" }, extra), jwtSecret_js_1.JWT_SECRET, {
    expiresIn: ACCESS_TOKEN_EXPIRY,
});
const generateRefreshToken = (userId, role, extra = {}) => jsonwebtoken_1.default.sign(Object.assign({ userId, role, type: "refresh" }, extra), jwtSecret_js_1.JWT_SECRET, {
    expiresIn: REFRESH_TOKEN_EXPIRY,
});
// Backwards-compatible alias
const generateToken = generateAccessToken;
/**
 * Tokens + safe user for a successful sign-in. `mfa: true` marks a session
 * that passed two-step (required for admins when ADMIN_MFA_REQUIRED=true).
 * `tv` ties refresh tokens to the account's tokenVersion.
 */
const issueSession = (user, charityId, { mfa = false } = {}) => {
    const tokenExtra = Object.assign(Object.assign(Object.assign({}, buildAuthExtras(user, charityId)), { tv: user.tokenVersion || 0 }), (mfa ? { mfa: true } : {}));
    const token = generateAccessToken(user._id.toString(), user.role, tokenExtra);
    const refreshToken = generateRefreshToken(user._id.toString(), user.role, tokenExtra);
    return {
        user: Object.assign(Object.assign({}, (0, accountSecurity_js_1.publicAccount)(user)), { charityId, staffRole: user.staffRole, permissions: tokenExtra.permissions || [] }),
        token,
        refreshToken,
    };
};
exports.issueSession = issueSession;
/** Password step passed: either a session, or a two-step challenge. */
const finishPasswordStep = (res, user, charityId, message) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    if ((_a = user.mfa) === null || _a === void 0 ? void 0 : _a.enabled) {
        if (user.mfa.method === "email") {
            const withSecrets = yield user.constructor.findById(user._id).select(mfa_service_js_1.MFA_SELECT);
            yield (0, mfa_service_js_1.sendEmailCode)(withSecrets, "login");
        }
        return res.status(200).json({
            mfaRequired: true,
            mfaToken: (0, mfa_service_js_1.issueChallenge)(user, { charityId }),
            method: user.mfa.method,
            emailHint: (0, mfa_service_js_1.maskEmail)(user.email),
            message: user.mfa.method === "email" ? "We emailed you a 6-digit code." : "Enter the 6-digit code from your authenticator app.",
        });
    }
    return res.status(200).json(Object.assign({ message }, (0, exports.issueSession)(user, charityId)));
});
const buildAuthExtras = (user, charityId) => {
    const extra = {};
    if (charityId)
        extra.charityId = charityId;
    if (user.role === "CHARITY_STAFF") {
        extra.permissions = (0, charityPermissions_js_1.resolveCharityStaffPermissions)(user.staffRole, user.permissions);
    }
    else if ((0, adminRoles_js_1.isAdminRole)(user.role)) {
        extra.permissions = (0, adminPermissions_js_1.resolveAdminPermissions)(user.role, user.permissions);
    }
    return extra;
};
// Utility to compare passwords
const comparePassword = (password, hashedPassword) => __awaiter(void 0, void 0, void 0, function* () {
    return bcryptjs_1.default.compare(password, hashedPassword);
});
const generateVerificationCode = () => String(crypto_1.default.randomInt(100000, 1000000));
// Register User
const registerUser = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const _a = req.body, { role, firstName, lastName, email, country } = _a, userData = __rest(_a, ["role", "firstName", "lastName", "email", "country"]);
        const name = `${firstName || ""} ${lastName || ""}`.trim();
        const PUBLIC_ROLES = ["USER", "CHARITY"];
        if (!PUBLIC_ROLES.includes(role)) {
            return res.status(403).json({
                message: "Admin accounts cannot be created via public registration. Use the admin team panel or a bootstrap seed.",
            });
        }
        const { isUkCountry } = yield Promise.resolve().then(() => __importStar(require("../../utils/ukValidation.js")));
        const { DEFAULT_COUNTRY } = yield Promise.resolve().then(() => __importStar(require("../../constants/platformPolicy.js")));
        const accountCountry = country || DEFAULT_COUNTRY;
        if (!isUkCountry(accountCountry)) {
            return res.status(400).json({
                message: "Angelpage starts in the United States and also welcomes people in Canada and the United Kingdom.",
            });
        }
        const isEmailTaken = (yield User_model_1.default.findOne({ email })) ||
            (yield Charity_model_1.default.findOne({ email })) ||
            (yield Admin_model_1.default.findOne({ email }));
        if (isEmailTaken) {
            return res.status(400).json({
                message: `This email is already in use for the ${isEmailTaken.role} role.`,
            });
        }
        let newUser;
        switch (role) {
            case "USER":
                newUser = new User_model_1.default(Object.assign(Object.assign({}, userData), { firstName, lastName, name, email, role, country: accountCountry }));
                break;
            case "CHARITY":
                if (!userData.charityNumber) {
                    return res.status(400).json({
                        message: "Charity registration number is required.",
                    });
                }
                newUser = new Charity_model_1.default(Object.assign(Object.assign({}, userData), { firstName, lastName, name, email, role, registrationStatus: "REGISTERED", country: accountCountry }));
                break;
            default:
                return res.status(400).json({ message: "Invalid role specified" });
        }
        // Generate a 6-digit verification code
        const verificationCode = generateVerificationCode();
        const verificationExpiry = new Date(Date.now() + 15 * 60 * 1000); // Expire in 15 minutes
        newUser.verificationCode = verificationCode;
        newUser.verificationExpiry = verificationExpiry;
        yield newUser.save();
        if (role === "USER") {
            try {
                yield (0, guestOrderLink_service_js_1.linkGuestOrdersToAccount)(newUser._id, email, role);
            }
            catch (linkErr) {
                console.error("Guest order link on register failed:", linkErr);
            }
        }
        try {
            yield (0, email_1.sendVerificationEmail)({
                email: newUser.email,
                firstName,
                verificationCode,
            });
            yield (0, email_1.sendWelcomeEmail)({
                email: newUser.email,
                firstName: newUser.firstName,
                userId: newUser._id.toString(),
                role: newUser.role,
            });
            (0, marketingJourneys_service_js_1.fireMarketingEvent)(marketingJourneys_service_js_1.JOURNEY_EVENTS.USER_REGISTERED, {
                email: newUser.email,
                firstName: newUser.firstName,
                role: newUser.role,
                userId: newUser._id.toString(),
            });
        }
        catch (emailError) {
            console.error("Registration emails failed (account still created):", emailError);
        }
        const token = jsonwebtoken_1.default.sign({ userId: newUser._id, role: newUser.role }, jwtSecret_js_1.JWT_SECRET, { expiresIn: "15m" });
        res.status(201).json({
            message: "Registration successful. Please verify your email.",
            user: (0, accountSecurity_js_1.publicAccount)(newUser),
            token,
        });
    }
    catch (error) {
        console.error("Error during registration:", error);
        res
            .status(500)
            .json({ message: "Registration failed", error: error.message });
    }
});
exports.registerUser = registerUser;
// Verify Email (Handle Expired Codes by Allowing Resend)
const verifyEmail = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { email, verificationCode } = req.body;
        const sel = "+verificationCode +verificationExpiry +verificationAttempts";
        const user = (yield User_model_1.default.findOne({ email }).select(sel)) ||
            (yield Charity_model_1.default.findOne({ email }).select(sel)) ||
            (yield Admin_model_1.default.findOne({ email }).select(sel));
        if (!user) {
            return res.status(400).json({ message: "Invalid verification code." });
        }
        if (user.verified && !user.verificationCode) {
            return res.status(200).json({ message: "Email already verified." });
        }
        if ((user.verificationAttempts || 0) >= 5) {
            return res.status(429).json({ message: "Too many wrong codes. Request a new code." });
        }
        if (!user.verificationExpiry || user.verificationExpiry < new Date()) {
            return res.status(400).json({ message: "Verification code has expired. Please request a new code." });
        }
        const a = Buffer.from(String(user.verificationCode || ""));
        const b = Buffer.from(String(verificationCode || ""));
        if (!a.length || a.length !== b.length || !crypto_1.default.timingSafeEqual(a, b)) {
            user.verificationAttempts = (user.verificationAttempts || 0) + 1;
            yield user.save();
            return res.status(400).json({ message: "Invalid verification code." });
        }
        user.verified = true;
        user.verificationCode = undefined;
        user.verificationExpiry = undefined;
        user.verificationAttempts = 0;
        yield user.save();
        (0, email_1.sendEmail)({
            to: user.email,
            subject: "Email Verification Completed",
            text: `Hello ${user.firstName || ""}, your email verification is complete.`,
        }).catch((e) => console.error("verification-complete email:", e.message));
        res.status(200).json({ message: "Email verified successfully." });
    }
    catch (error) {
        console.error("Error verifying email:", error.message);
        res.status(400).json({ message: "Error verifying email." });
    }
});
exports.verifyEmail = verifyEmail;
// Resend Verification Code
const resendVerificationEmail = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { email } = req.body;
        const user = (yield User_model_1.default.findOne({ email })) ||
            (yield Charity_model_1.default.findOne({ email })) ||
            (yield Admin_model_1.default.findOne({ email }));
        // Same answer whether or not the email exists
        if (user && !user.verified) {
            const verificationCode = generateVerificationCode();
            user.verificationCode = verificationCode;
            user.verificationExpiry = new Date(Date.now() + 15 * 60 * 1000);
            user.verificationAttempts = 0;
            yield user.save();
            yield (0, email_1.sendVerificationEmail)({ email: user.email, firstName: user.firstName, verificationCode });
        }
        res.status(200).json({ message: "If that account needs verifying, a new code is on its way." });
    }
    catch (error) {
        console.error("Error resending verification email:", error.message);
        res.status(500).json({ message: "Failed to resend verification code." });
    }
});
exports.resendVerificationEmail = resendVerificationEmail;
// Login User
const loginUser = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    try {
        const { email, password, role } = req.body;
        // Retrieve the user based on role
        let user;
        let charityId;
        switch (role) {
            case "USER":
                user = yield User_model_1.default.findOne({ email });
                break;
            case "CHARITY":
                user = yield Charity_model_1.default.findOne({ email });
                if (!user) {
                    const staff = yield CharityStaff_model_1.default.findOne({
                        email,
                        active: { $ne: false },
                    });
                    if (staff) {
                        user = staff;
                        charityId = (_a = staff.parentCharityId) === null || _a === void 0 ? void 0 : _a.toString();
                    }
                }
                break;
            case "CHARITY_STAFF":
                user = yield CharityStaff_model_1.default.findOne({
                    email,
                    active: { $ne: false },
                });
                if (user) {
                    charityId = (_b = user.parentCharityId) === null || _b === void 0 ? void 0 : _b.toString();
                }
                break;
            case "ADMIN":
                user = yield Admin_model_1.default.findOne({ email });
                break;
            default:
                return res.status(400).json({ message: "Invalid role specified" });
        }
        if (!user) {
            return res.status(400).json({ message: "Invalid email or password" });
        }
        if (user.role !== role) {
            if (!(role === "ADMIN" && (0, adminRoles_js_1.isAdminRole)(user.role))) {
                if (!(role === "CHARITY" && user.role === "CHARITY_STAFF") &&
                    !(role === "CHARITY_STAFF" && user.role === "CHARITY_STAFF")) {
                    return res.status(403).json({
                        message: `This account is registered as ${user.role}. Please sign in with the correct account type.`,
                    });
                }
            }
        }
        // Compare the password using bcrypt (social-only accounts may have none)
        const isMatch = Boolean(password && user.password) && (yield comparePassword(String(password), user.password));
        if (!isMatch) {
            return res.status(400).json({ message: "Invalid email or password" });
        }
        // Record login activity
        yield LoginActivity_model_1.default.create({
            userId: user._id,
            role: user.role,
        });
        if (user.role === "USER") {
            try {
                yield (0, guestOrderLink_service_js_1.linkGuestOrdersToAccount)(user._id, user.email, user.role);
            }
            catch (linkErr) {
                console.error("Guest order link on login failed:", linkErr);
            }
        }
        return finishPasswordStep(res, user, charityId, "Login successful");
    }
    catch (error) {
        console.error("Error during login:", error.message);
        res.status(500).json({ message: "Login failed" });
    }
});
exports.loginUser = loginUser;
// Send Password Reset Email
const requestPasswordReset = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const { email, role } = req.body;
    try {
        let user;
        switch (role) {
            case "USER":
                user = yield User_model_1.default.findOne({ email });
                break;
            case "CHARITY":
                // Charity owners and their staff share the Charity login.
                user =
                    (yield Charity_model_1.default.findOne({ email })) ||
                        (yield CharityStaff_model_1.default.findOne({ email, active: { $ne: false } }));
                break;
            case "ADMIN":
                user = yield Admin_model_1.default.findOne({ email });
                break;
            default:
                return res.status(400).json({ message: "Invalid role specified" });
        }
        const GENERIC = { message: "If an account exists for that email and account type, we've sent a reset link." };
        const roleOk = user &&
            (user.role === role || (role === "ADMIN" && (0, adminRoles_js_1.isAdminRole)(user.role)) || (role === "CHARITY" && user.role === "CHARITY_STAFF"));
        // Same answer either way, so the form can't be used to find out who has an account
        if (!roleOk)
            return res.json(GENERIC);
        // Short-lived reset token, signed with the current password hash so it
        // stops working as soon as the password changes (single use).
        const resetToken = jsonwebtoken_1.default.sign({ userId: user._id, role: user.role }, resetSecretFor(user), { expiresIn: "10m" });
        yield (0, email_1.sendPasswordResetEmail)({
            email: user.email,
            resetToken,
            firstName: user.firstName,
        });
        res.json({ message: "If an account exists for that email and account type, we've sent a reset link." });
    }
    catch (error) {
        console.error("Error sending password reset email:", ((_a = error.response) === null || _a === void 0 ? void 0 : _a.body) || error.message || error);
        const hint = ((_b = error.message) === null || _b === void 0 ? void 0 : _b.includes("Failed to send"))
            ? " Email could not be sent — check SENDGRID_FROM is a verified sender."
            : "";
        res.status(500).json({ message: `Failed to send password reset email.${hint}` });
    }
});
exports.requestPasswordReset = requestPasswordReset;
/** Per-user secret for reset links: invalid once the password hash changes. */
const resetSecretFor = user => `${jwtSecret_js_1.JWT_SECRET}:${String(user.password || "").slice(-16)}`;
// Reset Password
const resetPassword = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { token, newPassword } = req.body;
        const unverified = jsonwebtoken_1.default.decode(token);
        if (!unverified || typeof unverified !== "object") {
            return res.status(400).json({ message: "Invalid or expired reset token." });
        }
        const { userId, role } = unverified;
        if (!newPassword || String(newPassword).length < 8) {
            return res.status(400).json({ message: "Password must be at least 8 characters." });
        }
        // The token carries the account's own role: sub-admins (OPS_ADMIN etc.)
        // live in the Admin collection and charity staff in CharityStaff.
        let user;
        if (role === "USER")
            user = yield User_model_1.default.findById(userId);
        else if (role === "CHARITY")
            user = yield Charity_model_1.default.findById(userId);
        else if (role === "CHARITY_STAFF")
            user = yield CharityStaff_model_1.default.findById(userId);
        else if ((0, adminRoles_js_1.isAdminRole)(role))
            user = yield Admin_model_1.default.findById(userId);
        else
            return res.status(400).json({ message: "Invalid role specified." });
        if (!user) {
            return res.status(404).json({ message: "User not found." });
        }
        // Throws if expired, tampered with, or already used (password changed).
        jsonwebtoken_1.default.verify(token, resetSecretFor(user));
        // Directly update the password, Mongoose middleware will handle hashing.
        // Bumping tokenVersion signs out every other session.
        user.password = newPassword;
        user.tokenVersion = (user.tokenVersion || 0) + 1;
        yield user.save();
        // Send password reset completion email
        yield (0, email_1.sendPasswordResetCompletionEmail)({
            email: user.email,
            firstName: user.firstName,
        });
        res.status(200).json({ message: "Password reset successful." });
    }
    catch (error) {
        console.error("Error resetting password:", error);
        res.status(400).json({ message: "Invalid or expired reset token." });
    }
});
exports.resetPassword = resetPassword;
/** DELETE /auth/delete-account — closes the signed-in user's own account only. */
const deleteAccount = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { userId, role } = req.user;
        if (role === "CHARITY_STAFF") {
            return res.status(403).json({ message: "Staff accounts are removed by the charity owner." });
        }
        if (role === "SUPER_ADMIN") {
            const others = yield Admin_model_1.default.countDocuments({ role: "SUPER_ADMIN", _id: { $ne: userId } });
            if (!others)
                return res.status(400).json({ message: "Add another super admin before closing this account." });
        }
        const Model = (0, exports.modelForRole)(role);
        if (!Model)
            return res.status(400).json({ message: "Invalid role specified" });
        const user = yield Model.findByIdAndDelete(userId);
        if (!user)
            return res.status(404).json({ message: "User not found" });
        res.json({ message: "Account deleted successfully" });
    }
    catch (error) {
        console.error("Error deleting account:", error.message);
        res.status(500).json({ message: "Failed to delete account" });
    }
});
exports.deleteAccount = deleteAccount;
/** Profile endpoints: only your own profile (admins can look anyone up). */
const canReadProfile = (req, email) => {
    if (!req.user)
        return false;
    if ((0, adminRoles_js_1.isAdminRole)(req.user.role))
        return true;
    return Boolean(req.user.email && String(req.user.email).toLowerCase() === String(email).toLowerCase());
};
// Fetch User Profile Data
const fetchUserProfile = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const { email } = req.params;
        if (req.user && !req.user.email) {
            const me = yield ((_a = (0, exports.modelForRole)(req.user.role)) === null || _a === void 0 ? void 0 : _a.findById(req.user.userId).select("email"));
            req.user.email = me === null || me === void 0 ? void 0 : me.email;
        }
        if (!canReadProfile(req, email)) {
            return res.status(403).json({ message: "You can only view your own profile." });
        }
        // Find user by email
        const user = (yield User_model_1.default.findOne({ email })) ||
            (yield Charity_model_1.default.findOne({ email })) ||
            (yield Admin_model_1.default.findOne({ email }));
        if (!user) {
            return res.status(404).json({ message: "User not found." });
        }
        // Calculate profile completion percentage
        const fields = [
            "firstName",
            "lastName",
            "email",
            "userName",
            "dateBirth",
            "profileImage",
            "addresses",
            "payments",
        ];
        let fieldsCompleted = 0;
        fields.forEach(field => {
            if (Array.isArray(user[field])) {
                if (user[field] && user[field].length > 0)
                    fieldsCompleted++;
            }
            else {
                if (user[field])
                    fieldsCompleted++;
            }
        });
        const totalFields = fields.length;
        const profileCompletionPercentage = (fieldsCompleted / totalFields) * 100;
        const profileCompleted = profileCompletionPercentage === 100;
        // Update the profileCompleted property if necessary
        if (user.profileCompleted !== profileCompleted) {
            user.profileCompleted = profileCompleted;
            yield user.save();
        }
        // Return user profile data without sensitive information like password or verification codes
        const profileData = (0, accountSecurity_js_1.publicAccount)(user);
        res.status(200).json({
            user: profileData,
            profileCompletionPercentage,
        });
    }
    catch (error) {
        console.error("Error fetching user data:", error);
        res.status(500).json({ message: "Error fetching user data." });
    }
});
exports.fetchUserProfile = fetchUserProfile;
const fetchCharityProfile = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const { email } = req.params;
        if (req.user && !req.user.email) {
            const me = yield ((_a = (0, exports.modelForRole)(req.user.role)) === null || _a === void 0 ? void 0 : _a.findById(req.user.userId).select("email"));
            req.user.email = me === null || me === void 0 ? void 0 : me.email;
        }
        if (!canReadProfile(req, email)) {
            return res.status(403).json({ message: "You can only view your own profile." });
        }
        // Find user by email
        const user = (yield User_model_1.default.findOne({ email })) ||
            (yield Charity_model_1.default.findOne({ email })) ||
            (yield Admin_model_1.default.findOne({ email }));
        if (!user) {
            return res.status(404).json({ message: "User not found." });
        }
        // Calculate profile completion percentage
        const fields = [
            "firstName",
            "lastName",
            "charityName",
            "charityNumber",
            "charityID",
            "email",
            "userName",
            "profileImage",
            "addresses",
            "payments",
        ];
        let fieldsCompleted = 0;
        fields.forEach(field => {
            if (Array.isArray(user[field])) {
                if (user[field] && user[field].length > 0)
                    fieldsCompleted++;
            }
            else {
                if (user[field])
                    fieldsCompleted++;
            }
        });
        const totalFields = fields.length;
        const profileCompletionPercentage = (fieldsCompleted / totalFields) * 100;
        const profileCompleted = profileCompletionPercentage === 100;
        // Update the profileCompleted property if necessary
        if (user.profileCompleted !== profileCompleted) {
            user.profileCompleted = profileCompleted;
            yield user.save();
        }
        // Return user profile data without sensitive information like password or verification codes
        const profileData = (0, accountSecurity_js_1.publicAccount)(user);
        res.status(200).json({
            user: profileData,
            profileCompletionPercentage,
        });
    }
    catch (error) {
        console.error("Error fetching user data:", error);
        res.status(500).json({ message: "Error fetching user data." });
    }
});
exports.fetchCharityProfile = fetchCharityProfile;
// Endpoint to check if the token is valid
const checkToken = (req, res) => {
    const authHeader = req.header("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Access denied. No token provided." });
    }
    const token = authHeader.replace("Bearer ", "");
    try {
        const decoded = jsonwebtoken_1.default.verify(token, jwtSecret_js_1.JWT_SECRET);
        if (decoded.type === "refresh") {
            return res.status(401).json({ message: "Access token required." });
        }
        if (Date.now() >= decoded.exp * 1000) {
            return res.status(401).json({ message: "Token has expired." });
        }
        return res.status(200).json({
            valid: true,
            userId: decoded.userId,
            role: decoded.role,
            charityId: decoded.charityId,
        });
    }
    catch (error) {
        console.error("Token validation error:", error.message);
        return res.status(401).json({ message: "Invalid or expired token." });
    }
};
exports.checkToken = checkToken;
const refreshAccessToken = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { refreshToken } = req.body;
        if (!refreshToken) {
            return res.status(400).json({ message: "Refresh token is required." });
        }
        const decoded = jsonwebtoken_1.default.verify(refreshToken, jwtSecret_js_1.JWT_SECRET);
        if (decoded.type !== "refresh") {
            return res.status(401).json({ message: "Invalid refresh token." });
        }
        // Refuse refresh tokens from before a password reset, and for deleted accounts
        const Model = (0, exports.modelForRole)(decoded.role);
        const account = Model ? yield Model.findById(decoded.userId).select("tokenVersion") : null;
        if (!account || (account.tokenVersion || 0) !== (decoded.tv || 0)) {
            return res.status(401).json({ message: "Session ended. Please sign in again." });
        }
        const tokenExtra = Object.assign(Object.assign(Object.assign(Object.assign({}, (decoded.charityId ? { charityId: decoded.charityId } : {})), (decoded.permissions ? { permissions: decoded.permissions } : {})), { tv: decoded.tv || 0 }), (decoded.mfa ? { mfa: true } : {}));
        const token = generateAccessToken(decoded.userId, decoded.role, tokenExtra);
        // Keep the same refresh token until it expires to avoid session races
        // that can invalidate the client copy and force an automatic logout.
        return res.status(200).json({
            token,
            refreshToken,
            userId: decoded.userId,
            role: decoded.role,
        });
    }
    catch (error) {
        console.error("Refresh token error:", error.message);
        return res.status(401).json({ message: "Invalid or expired refresh token." });
    }
});
exports.refreshAccessToken = refreshAccessToken;
/**
 * Server-to-server bridge used by the website's NextAuth callback after it
 * has verified Google/Facebook. The email in the body is trusted, so the
 * caller must present OAUTH_BRIDGE_SECRET. Without it this would let anyone
 * sign in as any email address.
 */
const oauthLogin = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const secret = process.env.OAUTH_BRIDGE_SECRET;
    const internalCall = req.oauthVerified === true;
    if (!internalCall) {
        if (!secret) {
            if (process.env.NODE_ENV === "production") {
                return res.status(503).json({ message: "Social sign-in is not configured (OAUTH_BRIDGE_SECRET)." });
            }
        }
        else if (req.get("x-angelpage-oauth-secret") !== secret) {
            return res.status(401).json({ message: "Unauthorized." });
        }
    }
    return oauthLoginCore(req, res);
});
exports.oauthLogin = oauthLogin;
/**
 * Native app sign-in: POST /auth/mobile/social { provider: "apple"|"google", idToken, intendedRole, name? }
 * The identity token is verified against Apple/Google keys before signing in.
 */
const mobileSocialLogin = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { provider, idToken, intendedRole = "USER", name } = req.body || {};
    if (!["apple", "google"].includes(provider) || typeof idToken !== "string") {
        return res.status(400).json({ message: "provider (apple|google) and idToken are required." });
    }
    try {
        const identity = yield (0, idTokenVerify_service_js_1.verifyIdToken)(provider, idToken);
        req.body = {
            email: identity.email,
            // Apple only sends the name on first sign-in, from the app
            name: identity.name || name || "",
            image: identity.picture || "",
            provider,
            providerId: identity.providerId,
            intendedRole: intendedRole === "CHARITY" ? "CHARITY" : "USER",
        };
        req.oauthVerified = true;
        return oauthLoginCore(req, res);
    }
    catch (e) {
        return res.status(401).json({ message: (e === null || e === void 0 ? void 0 : e.message) || "Could not verify sign-in." });
    }
});
exports.mobileSocialLogin = mobileSocialLogin;
const oauthLoginCore = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const { email, name, image, provider, providerId, intendedRole = "USER" } = req.body;
        if (!email || !provider) {
            return res.status(400).json({ message: "Email and provider are required." });
        }
        let user;
        let charityId;
        if (intendedRole === "CHARITY") {
            user = yield Charity_model_1.default.findOne({ email });
            if (!user) {
                const staff = yield CharityStaff_model_1.default.findOne({
                    email,
                    active: { $ne: false },
                });
                if (staff) {
                    user = staff;
                    charityId = (_a = staff.parentCharityId) === null || _a === void 0 ? void 0 : _a.toString();
                }
            }
            if (!user) {
                return res.status(404).json({
                    message: "No charity or staff account found for this email. Register your charity first.",
                });
            }
        }
        else if (intendedRole === "ADMIN") {
            user = yield Admin_model_1.default.findOne({ email });
            if (!user || !(0, adminRoles_js_1.isAdminRole)(user.role)) {
                return res.status(404).json({
                    message: "No admin account found for this email.",
                });
            }
        }
        else {
            user = yield User_model_1.default.findOne({ email });
            if (!user) {
                const nameParts = (name || "Angelpage User").trim().split(" ");
                const firstName = nameParts[0] || "User";
                const lastName = nameParts.slice(1).join(" ") || "Member";
                const randomPassword = crypto_1.default.randomBytes(32).toString("base64url");
                user = new User_model_1.default({
                    email,
                    firstName,
                    lastName,
                    userName: `${email.split("@")[0]}_${Date.now()}`,
                    password: randomPassword,
                    role: "USER",
                    verified: true,
                    profileImage: image || "",
                    profileCompleted: false,
                });
                yield user.save();
            }
        }
        if (user.role === "USER") {
            try {
                yield (0, guestOrderLink_service_js_1.linkGuestOrdersToAccount)(user._id, email, user.role);
            }
            catch (linkErr) {
                console.error("Guest order link on OAuth failed:", linkErr);
            }
        }
        return finishPasswordStep(res, user, charityId, "OAuth login successful");
    }
    catch (error) {
        console.error("OAuth login error:", error.message);
        return res.status(500).json({ message: "OAuth login failed." });
    }
});
const claimGuestOrders = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    try {
        const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.userId;
        const role = (_b = req.user) === null || _b === void 0 ? void 0 : _b.role;
        if (!userId) {
            return res.status(400).json({ message: "User context required." });
        }
        const user = yield User_model_1.default.findById(userId).select("email role");
        if (!(user === null || user === void 0 ? void 0 : user.email)) {
            return res.status(404).json({ message: "User not found." });
        }
        const result = yield (0, guestOrderLink_service_js_1.linkGuestOrdersToAccount)(userId, user.email, user.role || role);
        return res.status(200).json(Object.assign({ message: result.linked > 0
                ? `Linked ${result.linked} guest order(s) to your account.`
                : "No guest orders found for this email." }, result));
    }
    catch (error) {
        console.error("claimGuestOrders:", error);
        return res.status(500).json({ message: "Failed to link guest orders." });
    }
});
exports.claimGuestOrders = claimGuestOrders;
