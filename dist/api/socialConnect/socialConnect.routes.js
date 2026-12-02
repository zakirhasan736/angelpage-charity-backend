"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../../middlewares/auth.middleware");
const socialConnect_controller_js_1 = require("./socialConnect.controller.js");
/** Link TikTok, Instagram, YouTube, Facebook, LinkedIn, X: import past reels and auto-post. Sellers, charities and admins only. */
const router = (0, express_1.Router)();
const creators = (0, auth_middleware_1.authMiddleware)(["USER", "CHARITY", "CHARITY_STAFF", "ADMIN"]);
router.get("/", creators, socialConnect_controller_js_1.listConnections);
router.get("/my-products", creators, socialConnect_controller_js_1.listTaggableProducts);
router.get("/media", socialConnect_controller_js_1.mediaProxy); // public, Cloudinary-only (TikTok PULL_FROM_URL)
router.get("/:provider/start", creators, socialConnect_controller_js_1.startConnect);
router.get("/:provider/callback", socialConnect_controller_js_1.connectCallback); // platform redirect; trusted via encrypted state
router.get("/:provider/videos", creators, socialConnect_controller_js_1.listMyVideos);
router.delete("/:provider", creators, socialConnect_controller_js_1.disconnect);
exports.default = router;
