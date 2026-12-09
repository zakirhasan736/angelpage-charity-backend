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
exports.getSearchSuggestions = void 0;
const Product_model_1 = __importDefault(require("../../models/Product.model"));
const Charity_model_1 = __importDefault(require("../../models/Charity.model"));
const productMarket_js_1 = require("../../utils/productMarket.js");
const getSearchSuggestions = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { query } = req.query;
    if (!query || typeof query !== "string") {
        return res.status(400).json({ message: "Invalid query parameter" });
    }
    // escape user input: raw regex can throw or be very slow
    const q = query.trim().slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    try {
        // live products only (drafts and removed items stay private), in the shopper's market
        const products = yield Product_model_1.default.find({
            $and: [
                { status: "LIVE", isArchived: false },
                {
                    $or: [
                        { name: { $regex: q, $options: "i" } },
                        { category: { $regex: q, $options: "i" } },
                        { subcategory: { $regex: q, $options: "i" } },
                        { brand: { $regex: q, $options: "i" } },
                    ],
                },
                (0, productMarket_js_1.marketFilter)((0, productMarket_js_1.requestMarket)(req)) || {},
            ],
        })
            .select("_id name category subcategory brand")
            .limit(10);
        // Search for charities by charityName, storefrontId, or charityID
        const charities = yield Charity_model_1.default.find({
            $or: [
                { charityName: { $regex: q, $options: "i" } },
                { storefrontId: { $regex: q, $options: "i" } },
                { charityID: { $regex: q, $options: "i" } },
            ],
        })
            .select("charityName storefrontId charityID")
            .limit(6);
        // Combine product and charity results
        const suggestions = [
            ...products.map(product => ({
                id: product._id,
                name: product.name,
                category: product.category,
                subcategory: product.subcategory,
                brand: product.brand,
                type: "Product",
            })),
            ...charities.map(charity => ({
                id: charity.charityID,
                storefrontId: charity.storefrontId,
                name: charity.charityName,
                type: "Charity",
            })),
        ];
        res.status(200).json(suggestions);
    }
    catch (error) {
        console.error("Error fetching search suggestions:", error);
        res.status(500).json({ message: "Internal server error" });
    }
});
exports.getSearchSuggestions = getSearchSuggestions;
