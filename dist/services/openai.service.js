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
exports.aiPublicStatus = exports.isAiConfigured = exports.enrichSpreadsheetRows = exports.generateBrandedProductImages = exports.searchProductsByImage = exports.smartProductSearch = exports.suggestEvent = exports.enhanceBlogSeo = exports.enhanceListing = exports.analyzeProductImage = exports.callChat = void 0;
const Product_model_1 = __importDefault(require("../models/Product.model"));
const productMarket_js_1 = require("../utils/productMarket.js");
const cloudinary_1 = __importDefault(require("../config/cloudinary"));
const productCategories_js_1 = require("../constants/productCategories.js");
const getOpenAiKey = () => (process.env.OPENAI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
const getChatModel = () => process.env.OPENAI_MODEL || "gpt-4.1-mini";
const getChatFallback = () => process.env.OPENAI_FALLBACK_MODEL || "gpt-4o-mini";
const getImageModel = () => process.env.OPENAI_IMAGE_MODEL || "gpt-image-1";
const getImageQuality = () => process.env.OPENAI_IMAGE_QUALITY || "medium";
const categoryListText = () => productCategories_js_1.PRODUCT_CATEGORIES.map((c) => `${c.name}: ${c.subCategories.join(", ")}`).join("\n");
const ANGLES = [
    {
        id: "front",
        label: "Front",
        instruction: "Straight-on hero shot, product centered and fully visible.",
    },
    {
        id: "three-quarter",
        label: "Three-quarter",
        instruction: "Turned about 45 degrees so the depth and side of the product show.",
    },
    {
        id: "detail",
        label: "Detail",
        instruction: "Closer view of material, stitching, hardware, or the label. Still the same product.",
    },
];
const parseJsonResponse = (text) => {
    if (!text)
        throw new Error("Empty AI response");
    const trimmed = text.trim();
    try {
        return JSON.parse(trimmed);
    }
    catch (_a) {
        const match = trimmed.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
        if (match)
            return JSON.parse(match[0]);
        throw new Error("AI returned invalid JSON");
    }
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const parseOpenAiError = (status, errBody) => {
    var _a;
    let parsed;
    try {
        parsed = JSON.parse(errBody);
    }
    catch (_b) {
        parsed = null;
    }
    const apiMessage = ((_a = parsed === null || parsed === void 0 ? void 0 : parsed.error) === null || _a === void 0 ? void 0 : _a.message) || errBody || "Unknown OpenAI error";
    if (status === 401) {
        return new Error("OpenAI API key is invalid. Check OPENAI_API_KEY.");
    }
    if (status === 429) {
        return new Error("OpenAI rate limit reached. Wait a moment and try again.");
    }
    if (status === 404) {
        return new Error(`OpenAI model not found. Set OPENAI_MODEL to gpt-4.1-mini or gpt-4o-mini.`);
    }
    return new Error(`AI service error (${status}): ${String(apiMessage).slice(0, 220)}`);
};
const callChatOnce = (_a) => __awaiter(void 0, [_a], void 0, function* ({ prompt, imageBase64, mimeType, model }) {
    var _b, _c, _d;
    const key = getOpenAiKey();
    if (!key)
        throw new Error("OPENAI_API_KEY is not configured on the server.");
    const content = [{ type: "text", text: prompt }];
    if (imageBase64) {
        content.push({
            type: "image_url",
            image_url: {
                url: `data:${mimeType || "image/jpeg"};base64,${imageBase64}`,
            },
        });
    }
    const res = yield fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            model,
            temperature: 0.4,
            response_format: { type: "json_object" },
            messages: [{ role: "user", content }],
        }),
    });
    if (!res.ok) {
        const errBody = yield res.text();
        console.error("OpenAI chat error:", res.status, model, errBody.slice(0, 500));
        const err = parseOpenAiError(res.status, errBody);
        err.status = res.status;
        throw err;
    }
    const data = yield res.json();
    const text = ((_d = (_c = (_b = data === null || data === void 0 ? void 0 : data.choices) === null || _b === void 0 ? void 0 : _b[0]) === null || _c === void 0 ? void 0 : _c.message) === null || _d === void 0 ? void 0 : _d.content) || "";
    return parseJsonResponse(text);
});
const callChat = (_a) => __awaiter(void 0, [_a], void 0, function* ({ prompt, imageBase64, mimeType }) {
    const models = [...new Set([getChatModel(), getChatFallback()])];
    let lastError;
    for (const model of models) {
        try {
            return yield callChatOnce({ prompt, imageBase64, mimeType, model });
        }
        catch (err) {
            lastError = err;
            if (err.status === 429) {
                yield sleep(2500);
                try {
                    return yield callChatOnce({ prompt, imageBase64, mimeType, model });
                }
                catch (retryErr) {
                    lastError = retryErr;
                }
            }
            if ((err.status === 404 || err.status === 429) && models.indexOf(model) < models.length - 1) {
                continue;
            }
            throw lastError;
        }
    }
    throw lastError || new Error("AI service temporarily unavailable.");
});
exports.callChat = callChat;
const withSizeNotes = (result) => {
    if (!result || typeof result !== "object")
        return result;
    const notes = [result.sizeGuide, result.careInstructions].filter(Boolean).join(" ");
    if (!notes)
        return result;
    const description = result.additionalInfo || result.suggestedDescription || "";
    const combined = [description, notes].filter(Boolean).join("\n\n");
    if (result.additionalInfo || !result.suggestedDescription)
        result.additionalInfo = combined;
    if (result.suggestedDescription)
        result.suggestedDescription = combined;
    return result;
};
const listingJsonShape = `{
  "title": "concise marketplace title max 80 chars",
  "brand": "brand or empty string",
  "color": "primary colour",
  "material": "material if visible",
  "condition": "one of: New with tags, Like new, Good, Fair, Well worn",
  "category": "must be one category name from the allowed list",
  "subcategory": "must match a subcategory under the chosen category",
  "size": "size label such as M, UK 8, or empty",
  "sizeGuide": "one or two sentences on measurements or how the size fits",
  "careInstructions": "short care or use instructions",
  "additionalInfo": "2-4 sentence buyer-friendly description",
  "searchKeywords": ["5-8 search terms buyers might use"]
}`;
const analyzeProductImage = (imageBuffer, mimeType) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield (0, exports.callChat)({
        prompt: `You are a marketplace listing assistant for Angelpage, a charity-linked resale shop in the USA, Canada, and the UK.
Analyze this product image and return JSON only:
${listingJsonShape}
Pick the closest category and subcategory from:
${categoryListText()}`,
        imageBase64: imageBuffer.toString("base64"),
        mimeType,
    });
    return withSizeNotes(result);
});
exports.analyzeProductImage = analyzeProductImage;
const enhanceListing = (fields) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield (0, exports.callChat)({
        prompt: `Improve this Angelpage charity resale listing. Return JSON only:
{
  "suggestedTitle": "clear title max 80 chars",
  "suggestedDescription": "compelling 2-5 sentence description that includes size and care notes when relevant",
  "brand": "suggested brand or keep existing",
  "color": "suggested colour",
  "material": "suggested material",
  "category": "from allowed categories",
  "subcategory": "matching subcategory",
  "size": "size label or empty",
  "sizeGuide": "how the size fits, or empty",
  "careInstructions": "short care instructions, or empty",
  "searchKeywords": ["relevant keywords"]
}
Allowed categories:
${categoryListText()}

Current listing:
${JSON.stringify(fields, null, 2)}`,
    });
    return withSizeNotes(result);
});
exports.enhanceListing = enhanceListing;
const enhanceBlogSeo = (fields) => __awaiter(void 0, void 0, void 0, function* () {
    return (0, exports.callChat)({
        prompt: `You are an SEO copywriter for Angelpage, a charity-linked marketplace blog.
Return JSON only:
{
  "title": "engaging article title max 70 chars",
  "metaTitle": "SEO title max 60 chars with primary keyword",
  "metaDescription": "meta description 140-160 chars",
  "excerpt": "compelling excerpt 1-2 sentences for cards",
  "content": "article body 3-6 paragraphs using light HTML <p> tags",
  "category": "one of: ${productCategories_js_1.BLOG_CATEGORIES.join(", ")}",
  "tags": ["6-10 lowercase SEO tags"],
  "keywords": ["5-8 SEO keywords"],
  "slugSuggestion": "url-friendly-slug"
}
Input:
${JSON.stringify(fields, null, 2)}`,
    });
});
exports.enhanceBlogSeo = enhanceBlogSeo;
const suggestEvent = (fields) => __awaiter(void 0, void 0, void 0, function* () {
    return (0, exports.callChat)({
        prompt: `You are a community events copywriter for Angelpage.
Return JSON only:
{
  "title": "compelling event title max 80 chars",
  "excerpt": "short hook 1-2 sentences",
  "description": "full description 3-5 paragraphs",
  "category": "one of: ${productCategories_js_1.EVENT_CATEGORIES.join(", ")}",
  "eventType": "one of: ${productCategories_js_1.EVENT_TYPES.join(", ")}",
  "topic": "one-line topic",
  "pollQuestion": "optional poll question or empty string",
  "pollOptions": ["3-5 options if a poll is set, else empty array"],
  "keywords": ["5-8 discovery keywords"]
}
Context:
${JSON.stringify(fields, null, 2)}`,
    });
});
exports.suggestEvent = suggestEvent;
const buildProductSearchQuery = (terms) => {
    const unique = [...new Set(terms.filter(Boolean).map((t) => String(t).trim()))];
    if (!unique.length)
        return null;
    const orClauses = [];
    for (const term of unique.slice(0, 12)) {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        orClauses.push({ name: { $regex: escaped, $options: "i" } }, { brand: { $regex: escaped, $options: "i" } }, { category: { $regex: escaped, $options: "i" } }, { subcategory: { $regex: escaped, $options: "i" } }, { additionalInfo: { $regex: escaped, $options: "i" } });
    }
    return { status: "LIVE", $or: orClauses };
};
const smartProductSearch = (query, market) => __awaiter(void 0, void 0, void 0, function* () {
    const expansion = yield (0, exports.callChat)({
        prompt: `Expand this product search query for a charity resale marketplace.
Return JSON only: { "searchTerms": ["original query plus synonyms, brands, categories, typo fixes, max 10 terms"], "intent": "brief intent" }
Query: "${query}"`,
    });
    const terms = [query, ...(expansion.searchTerms || []), ...(expansion.keywords || [])];
    const mongoQuery = buildProductSearchQuery(terms);
    if (!mongoQuery)
        return { intent: expansion.intent, products: [] };
    const mf = (0, productMarket_js_1.marketFilter)(market);
    const products = yield Product_model_1.default.find(mf ? { $and: [mongoQuery, mf, { isArchived: false }] } : mongoQuery)
        .select("name brand category subcategory price currency images condition slug")
        .limit(20)
        .lean();
    return {
        intent: expansion.intent || "product search",
        searchTerms: terms.slice(0, 10),
        products,
    };
});
exports.smartProductSearch = smartProductSearch;
const searchProductsByImage = (imageBuffer, mimeType) => __awaiter(void 0, void 0, void 0, function* () {
    const analysis = yield (0, exports.analyzeProductImage)(imageBuffer, mimeType);
    const terms = [
        analysis.title,
        analysis.brand,
        analysis.color,
        analysis.category,
        analysis.subcategory,
        ...(analysis.searchKeywords || []),
    ].filter(Boolean);
    const mongoQuery = buildProductSearchQuery(terms);
    let products = [];
    if (mongoQuery) {
        const found = yield Product_model_1.default.find(mongoQuery)
            .select("name slug brand category subcategory price images condition")
            .limit(40)
            .lean();
        const scoreOf = (product) => {
            const name = String(product.name || "").toLowerCase();
            const brand = String(product.brand || "").toLowerCase();
            const category = String(product.category || "").toLowerCase();
            const subcategory = String(product.subcategory || "").toLowerCase();
            let score = 0;
            for (const raw of terms) {
                const term = String(raw).trim().toLowerCase();
                if (term.length < 2)
                    continue;
                if (name.includes(term))
                    score += 6;
                if (brand && (brand === term || brand.includes(term)))
                    score += 4;
                if (category === term || category.includes(term))
                    score += 5;
                if (subcategory === term || subcategory.includes(term))
                    score += 4;
            }
            return score;
        };
        products = found
            .map((product) => (Object.assign(Object.assign({}, product), { matchScore: scoreOf(product) })))
            .sort((a, b) => b.matchScore - a.matchScore)
            .slice(0, 8);
    }
    return { analysis, products, searchTerms: terms };
});
exports.searchProductsByImage = searchProductsByImage;
const imagePrompt = ({ hint, title, brand, angle }) => `Catalogue photograph for Angelpage, a charity marketplace.
Product: ${hint || title || "the item in the reference photo"}.
Brand to respect: ${brand || "keep any real marks already on the product; do not invent a logo"}.
Angle: ${angle.label}. ${angle.instruction}
Style: soft daylight studio, pale warm background, consistent Angelpage catalogue look, no text, no watermark, no extra props, no people, no hands. Keep the same product, colour, and shape.`;
const readImagePayload = (res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    if (!res.ok) {
        const errBody = yield res.text();
        console.error("OpenAI image error:", res.status, errBody.slice(0, 500));
        throw parseOpenAiError(res.status, errBody);
    }
    const data = yield res.json();
    const item = (_a = data === null || data === void 0 ? void 0 : data.data) === null || _a === void 0 ? void 0 : _a[0];
    const base64 = item === null || item === void 0 ? void 0 : item.b64_json;
    if (!base64)
        throw new Error("OpenAI did not return an image.");
    return base64;
});
const generateOneAngle = (_a) => __awaiter(void 0, [_a], void 0, function* ({ hint, title, brand, angle, imageBuffer, mimeType }) {
    const key = getOpenAiKey();
    if (!key)
        throw new Error("OPENAI_API_KEY is not configured on the server.");
    const prompt = imagePrompt({ hint, title, brand, angle });
    const model = getImageModel();
    const quality = getImageQuality();
    const postImage = (body, asForm) => fetch(asForm ? "https://api.openai.com/v1/images/edits" : "https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: asForm
            ? { Authorization: `Bearer ${key}` }
            : { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: asForm ? body : JSON.stringify(body),
    });
    let res;
    if (imageBuffer) {
        const form = new FormData();
        form.append("model", model);
        form.append("prompt", prompt);
        form.append("size", "1024x1024");
        form.append("quality", quality);
        form.append("n", "1");
        form.append("image", new Blob([imageBuffer], { type: mimeType || "image/jpeg" }), "product.jpg");
        res = yield postImage(form, true);
        if (res.status === 400) {
            const retry = new FormData();
            retry.append("model", "gpt-image-1");
            retry.append("prompt", prompt);
            retry.append("size", "1024x1024");
            retry.append("image", new Blob([imageBuffer], { type: mimeType || "image/jpeg" }), "product.jpg");
            res = yield postImage(retry, true);
        }
    }
    else {
        res = yield postImage({
            model,
            prompt,
            n: 1,
            size: "1024x1024",
            quality,
        }, false);
        if (res.status === 400) {
            res = yield postImage({ model: "gpt-image-1", prompt, n: 1, size: "1024x1024" }, false);
        }
    }
    const base64 = yield readImagePayload(res);
    let url = "";
    try {
        const uploaded = yield cloudinary_1.default.uploader.upload(`data:image/jpeg;base64,${base64}`, { folder: "products/ai" });
        url = uploaded.secure_url || "";
    }
    catch (err) {
        console.error("Cloudinary AI image upload:", err.message);
    }
    return { angle: angle.id, label: angle.label, mimeType: "image/jpeg", base64, url };
});
const generateBrandedProductImages = (_a) => __awaiter(void 0, [_a], void 0, function* ({ imageBuffer, mimeType, hint, title, brand, }) {
    const note = String(hint || title || "").trim();
    if (!imageBuffer && note.length < 3) {
        throw new Error("Add a product photo or a short description of the item.");
    }
    const images = yield Promise.all(ANGLES.map((angle) => generateOneAngle({ hint: note, title, brand, angle, imageBuffer, mimeType })));
    return { images };
});
exports.generateBrandedProductImages = generateBrandedProductImages;
const enrichSpreadsheetRows = (rows) => __awaiter(void 0, void 0, void 0, function* () {
    const source = Array.isArray(rows) ? rows.slice(0, 30) : [];
    if (!source.length)
        return { rows: [] };
    const compact = source.map((row, index) => ({
        index,
        name: row.name || row.title || "",
        brand: row.brand || "",
        category: row.category || "",
        subcategory: row.subcategory || "",
        condition: row.condition || "",
        size: row.size || "",
        additionalInfo: row.additionalInfo || row.description || "",
        price: row.price,
    }));
    const result = yield (0, exports.callChat)({
        prompt: `Fill missing marketplace copy for these Angelpage charity resale rows.
Return JSON only: { "rows": [ { "index": 0, "name": "", "size": "", "additionalInfo": "", "category": "", "subcategory": "" } ] }
Rules:
- Keep the same indexes and the same number of rows.
- Do not change price.
- Keep a name that is already specific. Only improve a name that is a short hint.
- Write additionalInfo as 2-3 buyer sentences plus a size or care note when you can infer one. Do not invent flaws.
- Leave category unchanged unless it is empty.
Allowed categories:
${categoryListText()}
Rows:
${JSON.stringify(compact)}`,
    });
    const updates = new Map((result.rows || []).map((row) => [Number(row.index), row]));
    const rowsOut = source.map((row, index) => {
        const update = updates.get(index) || {};
        return Object.assign(Object.assign({}, row), { name: update.name || row.name, size: update.size || row.size || "", additionalInfo: update.additionalInfo || row.additionalInfo || "", category: row.category || update.category || "", subcategory: row.subcategory || update.subcategory || "" });
    });
    return { rows: rowsOut };
});
exports.enrichSpreadsheetRows = enrichSpreadsheetRows;
const isAiConfigured = () => Boolean(getOpenAiKey());
exports.isAiConfigured = isAiConfigured;
const aiPublicStatus = () => ({
    enabled: (0, exports.isAiConfigured)(),
    provider: "openai",
    model: getChatModel(),
    fallbackModel: getChatFallback(),
    imageModel: getImageModel(),
});
exports.aiPublicStatus = aiPublicStatus;
