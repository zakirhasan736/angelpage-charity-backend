import rateLimit from "express-rate-limit";

const parsePositiveInt = (value, fallback) => {
	const parsed = Number.parseInt(String(value), 10);
	return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const defaultWindowMs = parsePositiveInt(
	process.env.RATE_LIMIT_WINDOW_MS,
	15 * 60 * 1000
);

const isRead = req => req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS";

// Browsing (GET) is cheap and a single page view can make several calls, so it
// gets its own, much larger allowance. Before this, 300 requests per 15 minutes
// covered everything and visitors hit 429s while just clicking around.
export const readRateLimiter = rateLimit({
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

export const apiRateLimiter = rateLimit({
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

export const authRateLimiter = rateLimit({
	windowMs: defaultWindowMs,
	max: parsePositiveInt(process.env.RATE_LIMIT_AUTH_MAX, 25),
	standardHeaders: true,
	legacyHeaders: false,
	message: {
		success: false,
		message: "Too many authentication attempts. Please try again later.",
	},
});

export const writeRateLimiter = rateLimit({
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
export const assistantRateLimiter = rateLimit({
	windowMs: 60 * 1000,
	max: parsePositiveInt(process.env.RATE_LIMIT_ASSISTANT_MAX, 12),
	standardHeaders: true,
	legacyHeaders: false,
	message: {
		success: false,
		message: "You're sending messages quickly. Wait a moment and try again.",
	},
});
