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
exports.getProductAlert = exports.setDealAlerts = exports.deleteProductAlert = exports.createProductAlert = exports.listMyAlerts = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const PriceAlert_model_js_1 = __importDefault(require("../../models/PriceAlert.model.js"));
const Product_model_1 = __importDefault(require("../../models/Product.model"));
const productSlug_js_1 = require("../../utils/productSlug.js");
const MAX_ALERTS = 200;
const userTypeOf = role => (role === "CHARITY" ? "CHARITY" : role === "ADMIN" ? "ADMIN" : "USER");
/** GET /alerts: the signed-in shopper's alerts, with current product prices. */
const listMyAlerts = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const alerts = yield PriceAlert_model_js_1.default.find({ user: req.user.userId, active: true })
            .populate("product", "name slug price images status isArchived stockRemaining previousPrice priceDroppedAt compareAtPrice")
            .sort({ createdAt: -1 })
            .lean();
        const deals = alerts.find(a => a.kind === "deals");
        res.json({
            dealAlerts: Boolean(deals),
            alerts: alerts
                .filter(a => a.kind === "product" && a.product)
                .map(a => {
                var _a;
                return ({
                    id: a._id,
                    productId: a.product._id,
                    targetPrice: (_a = a.targetPrice) !== null && _a !== void 0 ? _a : null,
                    priceAtSignup: a.priceAtSignup,
                    product: a.product,
                    createdAt: a.createdAt,
                });
            }),
        });
    }
    catch (err) {
        res.status(500).json({ message: "Could not load your alerts." });
    }
});
exports.listMyAlerts = listMyAlerts;
/** POST /alerts { productId, targetPrice? }: watch an item for a price drop / restock. */
const createProductAlert = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { productId } = req.body || {};
        if (!productId)
            return res.status(400).json({ message: "productId is required." });
        const product = yield Product_model_1.default.findOne((0, productSlug_js_1.resolveProductLookup)(String(productId))).select("price status isArchived");
        if (!product)
            return res.status(404).json({ message: "Product not found." });
        let targetPrice = req.body.targetPrice === undefined || req.body.targetPrice === "" ? undefined : Number(req.body.targetPrice);
        if (targetPrice !== undefined && (!Number.isFinite(targetPrice) || targetPrice <= 0)) {
            return res.status(400).json({ message: "Target price must be a positive number." });
        }
        if (targetPrice !== undefined && targetPrice >= product.price)
            targetPrice = undefined; // any drop counts
        const count = yield PriceAlert_model_js_1.default.countDocuments({ user: req.user.userId, active: true });
        if (count >= MAX_ALERTS)
            return res.status(400).json({ message: "You have the maximum number of alerts." });
        const alert = yield PriceAlert_model_js_1.default.findOneAndUpdate({ user: req.user.userId, kind: "product", product: product._id }, {
            $set: {
                userType: userTypeOf(req.user.role),
                active: true,
                priceAtSignup: product.price,
                targetPrice,
                lastNotifiedPrice: undefined,
            },
        }, { upsert: true, new: true, setDefaultsOnInsert: true });
        res.status(201).json({ success: true, alert });
    }
    catch (err) {
        res.status(500).json({ message: "Could not save the alert." });
    }
});
exports.createProductAlert = createProductAlert;
/** DELETE /alerts/product/:productId */
const deleteProductAlert = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { productId } = req.params;
        if (!mongoose_1.default.isValidObjectId(productId))
            return res.status(400).json({ message: "Invalid product." });
        yield PriceAlert_model_js_1.default.deleteOne({ user: req.user.userId, kind: "product", product: productId });
        res.json({ success: true });
    }
    catch (_a) {
        res.status(500).json({ message: "Could not remove the alert." });
    }
});
exports.deleteProductAlert = deleteProductAlert;
/** PUT /alerts/deals { enabled }: opt in or out of deal and seasonal offer alerts. */
const setDealAlerts = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const enabled = ((_a = req.body) === null || _a === void 0 ? void 0 : _a.enabled) !== false;
        if (enabled) {
            yield PriceAlert_model_js_1.default.findOneAndUpdate({ user: req.user.userId, kind: "deals", product: null }, { $set: { active: true, userType: userTypeOf(req.user.role) } }, { upsert: true, setDefaultsOnInsert: true });
        }
        else {
            yield PriceAlert_model_js_1.default.deleteOne({ user: req.user.userId, kind: "deals", product: null });
        }
        res.json({ success: true, dealAlerts: enabled });
    }
    catch (_b) {
        res.status(500).json({ message: "Could not update deal alerts." });
    }
});
exports.setDealAlerts = setDealAlerts;
/** GET /alerts/product/:productId: is the shopper watching this item? */
const getProductAlert = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const product = yield Product_model_1.default.findOne((0, productSlug_js_1.resolveProductLookup)(String(req.params.productId))).select("_id");
        if (!product)
            return res.json({ watching: false });
        const a = yield PriceAlert_model_js_1.default.findOne({ user: req.user.userId, kind: "product", product: product._id, active: true }).lean();
        res.json({ watching: Boolean(a), targetPrice: (_a = a === null || a === void 0 ? void 0 : a.targetPrice) !== null && _a !== void 0 ? _a : null });
    }
    catch (_b) {
        res.json({ watching: false });
    }
});
exports.getProductAlert = getProductAlert;
