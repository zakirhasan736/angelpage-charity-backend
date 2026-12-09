"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.assistantRateLimiter = exports.writeRateLimiter = exports.authRateLimiter = exports.apiRateLimiter = exports.readRateLimiter = void 0;
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const parsePositiveInt = (value, fallback) => {
    const parsed = Number.parseInt(String(value), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};
const defaultWindowMs = parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000);
const isRead = req => req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS";
// Browsing (GET) is cheap and a single page view can make several calls, so it
// gets its own, much larger allowance. Before this, 300 requests per 15 minutes
// covered everything and visitors hit 429s while just clicking around.
exports.readRateLimiter = (0, express_rate_limit_1.default)({
    windowMs: defaultWindowMs,
    max: parsePositiveInt(process.env.RATE_LIMIT_READ_MAX, 3000),
    skip: req => !isRead(req),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many requests. Please try again later.",
    },
});
exports.apiRateLimiter = (0, express_rate_limit_1.default)({
    windowMs: defaultWindowMs,
    max: parsePositiveInt(process.env.RATE_LIMIT_MAX, 300),
    skip: isRead,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many requests. Please try again later.",
    },
});
exports.authRateLimiter = (0, express_rate_limit_1.default)({
    windowMs: defaultWindowMs,
    max: parsePositiveInt(process.env.RATE_LIMIT_AUTH_MAX, 25),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many authentication attempts. Please try again later.",
    },
});
exports.writeRateLimiter = (0, express_rate_limit_1.default)({
    windowMs: 60 * 1000,
    max: parsePositiveInt(process.env.RATE_LIMIT_WRITE_MAX, 40),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many write requests. Please slow down.",
    },
});
// Shopping assistant: each message costs two model calls, so cap per visitor.
exports.assistantRateLimiter = (0, express_rate_limit_1.default)({
    windowMs: 60 * 1000,
    max: parsePositiveInt(process.env.RATE_LIMIT_ASSISTANT_MAX, 12),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "You're sending messages quickly. Wait a moment and try again.",
    },
});
