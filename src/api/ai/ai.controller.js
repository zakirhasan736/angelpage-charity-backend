import {
	analyzeProductImage,
	enhanceListing,
	enhanceBlogSeo,
	suggestEvent,
	smartProductSearch,
	searchProductsByImage,
	generateBrandedProductImages,
	enrichSpreadsheetRows,
	aiPublicStatus,
} from "../../services/openai.service.js";
import { shopAssistant, STARTERS } from "../../services/shopAssistant.service.js";
import { isAiConfigured } from "../../services/openai.service.js";

export const aiStatus = (req, res) => {
	res.json(aiPublicStatus());
};

export const analyzeImage = async (req, res) => {
	try {
		if (!req.file?.buffer) {
			return res.status(400).json({ error: "Image file is required." });
		}
		const result = await analyzeProductImage(req.file.buffer, req.file.mimetype);
		res.json({ success: true, ...result });
	} catch (err) {
		console.error("analyzeImage:", err.message);
		res.status(500).json({ error: err.message || "Image analysis failed." });
	}
};

export const enhanceListingHandler = async (req, res) => {
	try {
		const result = await enhanceListing(req.body || {});
		res.json({ success: true, ...result });
	} catch (err) {
		console.error("enhanceListing:", err.message);
		res.status(500).json({ error: err.message || "Listing enhancement failed." });
	}
};

export const enhanceBlogHandler = async (req, res) => {
	try {
		const result = await enhanceBlogSeo(req.body || {});
		res.json({ success: true, ...result });
	} catch (err) {
		console.error("enhanceBlog:", err.message);
		res.status(500).json({ error: err.message || "Blog SEO generation failed." });
	}
};

export const suggestEventHandler = async (req, res) => {
	try {
		const result = await suggestEvent(req.body || {});
		res.json({ success: true, ...result });
	} catch (err) {
		console.error("suggestEvent:", err.message);
		res.status(500).json({ error: err.message || "Event suggestion failed." });
	}
};

export const smartSearchHandler = async (req, res) => {
	try {
		const { query, market } = req.body || {};
		if (!query || typeof query !== "string" || query.trim().length < 2) {
			return res.status(400).json({ error: "Query must be at least 2 characters." });
		}
		const result = await smartProductSearch(query.trim(), market);
		res.json({ success: true, ...result });
	} catch (err) {
		console.error("smartSearch:", err.message);
		res.status(500).json({ error: err.message || "Smart search failed." });
	}
};

export const generateProductImagesHandler = async (req, res) => {
	try {
		const hint = String(req.body?.hint || req.body?.title || "").trim();
		const result = await generateBrandedProductImages({
			imageBuffer: req.file?.buffer,
			mimeType: req.file?.mimetype,
			hint,
			title: req.body?.title || "",
			brand: req.body?.brand || "",
		});
		res.json({ success: true, ...result });
	} catch (err) {
		console.error("generateProductImages:", err.message);
		res.status(500).json({ error: err.message || "Product image generation failed." });
	}
};

export const enrichSpreadsheetHandler = async (req, res) => {
	try {
		const rows = req.body?.rows;
		if (!Array.isArray(rows) || rows.length === 0) {
			return res.status(400).json({ error: "A rows array is required." });
		}
		const result = await enrichSpreadsheetRows(rows);
		res.json({ success: true, ...result });
	} catch (err) {
		console.error("enrichSpreadsheet:", err.message);
		res.status(500).json({ error: err.message || "Spreadsheet assist failed." });
	}
};

export const searchByImageHandler = async (req, res) => {
	try {
		if (!req.file?.buffer) {
			return res.status(400).json({ error: "Image file is required." });
		}
		const result = await searchProductsByImage(req.file.buffer, req.file.mimetype);
		res.json({ success: true, ...result });
	} catch (err) {
		console.error("searchByImage:", err.message);
		res.status(500).json({ error: err.message || "Image search failed." });
	}
};


/** GET /ai/shop-assistant: starter prompts and whether the AI is switched on. */
export const shopAssistantStarters = (_req, res) => {
	res.json({ enabled: true, ai: isAiConfigured(), starters: STARTERS });
};

/** POST /ai/shop-assistant { messages: [{role, content}], context: { page, productId, cart, market } } */
export const shopAssistantHandler = async (req, res) => {
	try {
		const { messages, context } = req.body || {};
		const result = await shopAssistant({ messages, context: context && typeof context === "object" ? context : {} });
		res.json({ success: true, ...result });
	} catch (err) {
		console.error("shopAssistant:", err.message);
		res.status(500).json({ error: "The assistant is having trouble right now. Please try again." });
	}
};
