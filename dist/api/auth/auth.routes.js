"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_controller_1 = require("./auth.controller");
const auth_middleware_1 = require("../../middlewares/auth.middleware");
const mfa_controller_js_1 = require("./mfa.controller.js");
const captcha_middleware_js_1 = require("../../middlewares/captcha.middleware.js");
const validation_middleware_1 = require("../../middlewares/validation.middleware");
const router = (0, express_1.Router)();
// Public routes
router.post("/register", captcha_middleware_js_1.verifyCaptcha, validation_middleware_1.validateRegister, auth_controller_1.registerUser);
router.post("/verify-email", auth_controller_1.verifyEmail);
router.post("/resend-verify-email", auth_controller_1.resendVerificationEmail);
// own profile only (admins: anyone)
router.get("/profile/:email", (0, auth_middleware_1.authMiddleware)(), auth_controller_1.fetchUserProfile);
router.get("/charity-profile/:email", (0, auth_middleware_1.authMiddleware)(), auth_controller_1.fetchCharityProfile);
router.post("/login", captcha_middleware_js_1.verifyCaptcha, auth_controller_1.loginUser);
router.post("/request-password-reset", captcha_middleware_js_1.verifyCaptcha, auth_controller_1.requestPasswordReset);
router.post("/reset-password", auth_controller_1.resetPassword);
router.get("/check-token", auth_controller_1.checkToken);
router.post("/refresh", auth_controller_1.refreshAccessToken);
router.post("/oauth", auth_controller_1.oauthLogin);
// Two-step sign-in: finish a sign-in that returned { mfaRequired, mfaToken }
router.post("/mfa/verify", mfa_controller_js_1.verifyChallenge);
router.post("/mfa/resend", mfa_controller_js_1.resendChallengeEmail);
// Two-step settings (any signed-in account: user, charity, staff, admin)
router.get("/mfa", (0, auth_middleware_1.authMiddleware)(), mfa_controller_js_1.getMfaStatus);
router.post("/mfa/totp/setup", (0, auth_middleware_1.authMiddleware)(), mfa_controller_js_1.startTotpSetup);
router.post("/mfa/totp/enable", (0, auth_middleware_1.authMiddleware)(), mfa_controller_js_1.confirmTotpSetup);
router.post("/mfa/email/send", (0, auth_middleware_1.authMiddleware)(), mfa_controller_js_1.sendManageEmailCode);
router.post("/mfa/email/enable", (0, auth_middleware_1.authMiddleware)(), mfa_controller_js_1.confirmEmailSetup);
router.post("/mfa/disable", (0, auth_middleware_1.authMiddleware)(), mfa_controller_js_1.disableMfa);
router.post("/mfa/recovery-codes", (0, auth_middleware_1.authMiddleware)(), mfa_controller_js_1.regenerateRecoveryCodes);
router.post("/sessions/revoke", (0, auth_middleware_1.authMiddleware)(), mfa_controller_js_1.revokeOtherSessions);
// iOS app: Sign in with Apple / Google (identity token verified server-side)
router.post("/mobile/social", auth_controller_1.mobileSocialLogin);
router.post("/claim-guest-orders", (0, auth_middleware_1.authMiddleware)(), auth_controller_1.claimGuestOrders);
// Protected route
router.delete("/delete-account", (0, auth_middleware_1.authMiddleware)(), auth_controller_1.deleteAccount); // Authenticated users can delete their account
exports.default = router;
