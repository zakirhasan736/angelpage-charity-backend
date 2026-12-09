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
exports.shopAssistantHandler = exports.shopAssistantStarters = exports.searchByImageHandler = exports.enrichSpreadsheetHandler = exports.generateProductImagesHandler = exports.smartSearchHandler = exports.suggestEventHandler = exports.enhanceBlogHandler = exports.enhanceListingHandler = exports.analyzeImage = exports.aiStatus = void 0;
const openai_service_js_1 = require("../../services/openai.service.js");
const shopAssistant_service_js_1 = require("../../services/shopAssistant.service.js");
const openai_service_js_2 = require("../../services/openai.service.js");
const aiStatus = (req, res) => {
    res.json((0, openai_service_js_1.aiPublicStatus)());
};
exports.aiStatus = aiStatus;
const analyzeImage = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        if (!((_a = req.file) === null || _a === void 0 ? void 0 : _a.buffer)) {
            return res.status(400).json({ error: "Image file is required." });
        }
        const result = yield (0, openai_service_js_1.analyzeProductImage)(req.file.buffer, req.file.mimetype);
        res.json(Object.assign({ success: true }, result));
    }
    catch (err) {
        console.error("analyzeImage:", err.message);
        res.status(500).json({ error: err.message || "Image analysis failed." });
    }
});
exports.analyzeImage = analyzeImage;
const enhanceListingHandler = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const result = yield (0, openai_service_js_1.enhanceListing)(req.body || {});
        res.json(Object.assign({ success: true }, result));
    }
    catch (err) {
        console.error("enhanceListing:", err.message);
        res.status(500).json({ error: err.message || "Listing enhancement failed." });
    }
});
exports.enhanceListingHandler = enhanceListingHandler;
const enhanceBlogHandler = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const result = yield (0, openai_service_js_1.enhanceBlogSeo)(req.body || {});
        res.json(Object.assign({ success: true }, result));
    }
    catch (err) {
        console.error("enhanceBlog:", err.message);
        res.status(500).json({ error: err.message || "Blog SEO generation failed." });
    }
});
exports.enhanceBlogHandler = enhanceBlogHandler;
const suggestEventHandler = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const result = yield (0, openai_service_js_1.suggestEvent)(req.body || {});
        res.json(Object.assign({ success: true }, result));
    }
    catch (err) {
        console.error("suggestEvent:", err.message);
        res.status(500).json({ error: err.message || "Event suggestion failed." });
    }
});
exports.suggestEventHandler = suggestEventHandler;
const smartSearchHandler = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { query, market } = req.body || {};
        if (!query || typeof query !== "string" || query.trim().length < 2) {
            return res.status(400).json({ error: "Query must be at least 2 characters." });
        }
        const result = yield (0, openai_service_js_1.smartProductSearch)(query.trim(), market);
        res.json(Object.assign({ success: true }, result));
    }
    catch (err) {
        console.error("smartSearch:", err.message);
        res.status(500).json({ error: err.message || "Smart search failed." });
    }
});
exports.smartSearchHandler = smartSearchHandler;
const generateProductImagesHandler = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f;
    try {
        const hint = String(((_a = req.body) === null || _a === void 0 ? void 0 : _a.hint) || ((_b = req.body) === null || _b === void 0 ? void 0 : _b.title) || "").trim();
        const result = yield (0, openai_service_js_1.generateBrandedProductImages)({
            imageBuffer: (_c = req.file) === null || _c === void 0 ? void 0 : _c.buffer,
            mimeType: (_d = req.file) === null || _d === void 0 ? void 0 : _d.mimetype,
            hint,
            title: ((_e = req.body) === null || _e === void 0 ? void 0 : _e.title) || "",
            brand: ((_f = req.body) === null || _f === void 0 ? void 0 : _f.brand) || "",
        });
        res.json(Object.assign({ success: true }, result));
    }
    catch (err) {
        console.error("generateProductImages:", err.message);
        res.status(500).json({ error: err.message || "Product image generation failed." });
    }
});
exports.generateProductImagesHandler = generateProductImagesHandler;
const enrichSpreadsheetHandler = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const rows = (_a = req.body) === null || _a === void 0 ? void 0 : _a.rows;
        if (!Array.isArray(rows) || rows.length === 0) {
            return res.status(400).json({ error: "A rows array is required." });
        }
        const result = yield (0, openai_service_js_1.enrichSpreadsheetRows)(rows);
        res.json(Object.assign({ success: true }, result));
    }
    catch (err) {
        console.error("enrichSpreadsheet:", err.message);
        res.status(500).json({ error: err.message || "Spreadsheet assist failed." });
    }
});
exports.enrichSpreadsheetHandler = enrichSpreadsheetHandler;
const searchByImageHandler = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        if (!((_a = req.file) === null || _a === void 0 ? void 0 : _a.buffer)) {
            return res.status(400).json({ error: "Image file is required." });
        }
        const result = yield (0, openai_service_js_1.searchProductsByImage)(req.file.buffer, req.file.mimetype);
        res.json(Object.assign({ success: true }, result));
    }
    catch (err) {
        console.error("searchByImage:", err.message);
        res.status(500).json({ error: err.message || "Image search failed." });
    }
});
exports.searchByImageHandler = searchByImageHandler;
/** GET /ai/shop-assistant: starter prompts and whether the AI is switched on. */
const shopAssistantStarters = (_req, res) => {
    res.json({ enabled: true, ai: (0, openai_service_js_2.isAiConfigured)(), starters: shopAssistant_service_js_1.STARTERS });
};
exports.shopAssistantStarters = shopAssistantStarters;
/** POST /ai/shop-assistant { messages: [{role, content}], context: { page, productId, cart, market } } */
const shopAssistantHandler = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { messages, context } = req.body || {};
        const result = yield (0, shopAssistant_service_js_1.shopAssistant)({ messages, context: context && typeof context === "object" ? context : {} });
        res.json(Object.assign({ success: true }, result));
    }
    catch (err) {
        console.error("shopAssistant:", err.message);
        res.status(500).json({ error: "The assistant is having trouble right now. Please try again." });
    }
});
exports.shopAssistantHandler = shopAssistantHandler;
