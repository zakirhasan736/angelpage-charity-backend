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
exports.titleForType = exports.fcmConfigured = exports.nativePushConfigured = void 0;
exports.sendNativePush = sendNativePush;
/**
 * Native push for the phone apps.
 * iOS uses APNs. Android uses FCM HTTP v1. Each platform is skipped on its
 * own when its keys are missing, so the website keeps working.
 *
 * APNs:
 *   APNS_KEY_ID, APNS_TEAM_ID, APNS_BUNDLE_ID (com.angelpage), APNS_PRIVATE_KEY
 * FCM:
 *   FCM_SERVICE_ACCOUNT  service-account JSON (private_key newlines as \n)
 *   FCM_PROJECT_ID       optional if the JSON includes project_id
 */
const node_http2_1 = __importDefault(require("node:http2"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const DeviceToken_model_1 = __importDefault(require("../models/DeviceToken.model"));
const HOSTS = {
    production: "https://api.push.apple.com",
    sandbox: "https://api.sandbox.push.apple.com",
};
const cfg = () => ({
    keyId: process.env.APNS_KEY_ID,
    teamId: process.env.APNS_TEAM_ID,
    bundleId: process.env.APNS_BUNDLE_ID,
    key: (process.env.APNS_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
});
const nativePushConfigured = () => {
    const c = cfg();
    return Boolean(c.keyId && c.teamId && c.bundleId && c.key);
};
exports.nativePushConfigured = nativePushConfigured;
let cached = { token: "", at: 0 };
const providerToken = () => {
    // Apple accepts a provider token for up to 60 minutes; refresh at 50.
    if (cached.token && Date.now() - cached.at < 50 * 60 * 1000)
        return cached.token;
    const c = cfg();
    cached = {
        token: jsonwebtoken_1.default.sign({ iss: c.teamId }, c.key, { algorithm: "ES256", keyid: c.keyId }),
        at: Date.now(),
    };
    return cached.token;
};
const sessions = {};
const sessionFor = env => {
    const s = sessions[env];
    if (s && !s.closed && !s.destroyed)
        return s;
    const next = node_http2_1.default.connect(HOSTS[env]);
    next.on("error", () => next.destroy());
    next.on("goaway", () => next.close());
    sessions[env] = next;
    return next;
};
const sendOne = (device, body) => new Promise(resolve => {
    const c = cfg();
    const req = sessionFor(device.environment || "production").request({
        ":method": "POST",
        ":path": `/3/device/${device.token}`,
        authorization: `bearer ${providerToken()}`,
        "apns-topic": c.bundleId,
        "apns-push-type": "alert",
        "apns-priority": "10",
        "content-type": "application/json",
    });
    let status = 0;
    let data = "";
    req.on("response", h => (status = Number(h[":status"])));
    req.on("data", d => (data += d));
    req.on("end", () => resolve({ status, data }));
    req.on("error", () => resolve({ status: 0, data: "" }));
    req.setTimeout(10000, () => {
        req.close();
        resolve({ status: 0, data: "timeout" });
    });
    req.end(JSON.stringify(body));
});
const fcmCfg = () => {
    let account = null;
    if (process.env.FCM_SERVICE_ACCOUNT) {
        try {
            account = JSON.parse(process.env.FCM_SERVICE_ACCOUNT);
        }
        catch (_a) {
            account = null;
        }
    }
    return {
        projectId: process.env.FCM_PROJECT_ID || (account === null || account === void 0 ? void 0 : account.project_id),
        account,
    };
};
const fcmConfigured = () => {
    var _a, _b;
    const c = fcmCfg();
    return Boolean(c.projectId && ((_a = c.account) === null || _a === void 0 ? void 0 : _a.client_email) && ((_b = c.account) === null || _b === void 0 ? void 0 : _b.private_key));
};
exports.fcmConfigured = fcmConfigured;
let fcmCached = { token: "", at: 0 };
const fcmAccessToken = () => __awaiter(void 0, void 0, void 0, function* () {
    if (fcmCached.token && Date.now() - fcmCached.at < 50 * 60 * 1000)
        return fcmCached.token;
    const { account } = fcmCfg();
    const now = Math.floor(Date.now() / 1000);
    const assertion = jsonwebtoken_1.default.sign({
        iss: account.client_email,
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600,
    }, account.private_key, { algorithm: "RS256" });
    const response = yield fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
            grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
            assertion,
        }),
    });
    const json = yield response.json();
    if (!json.access_token)
        throw new Error("FCM auth failed");
    fcmCached = { token: json.access_token, at: Date.now() };
    return json.access_token;
});
const sendFcm = (device, msg) => __awaiter(void 0, void 0, void 0, function* () {
    const { projectId } = fcmCfg();
    const data = {};
    Object.entries(msg.data || {}).forEach(([key, value]) => {
        if (value != null)
            data[key] = String(value);
    });
    const response = yield fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${yield fcmAccessToken()}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            message: {
                token: device.token,
                notification: {
                    title: msg.title || "Angelpage",
                    body: String(msg.body).slice(0, 240),
                },
                data,
                android: { priority: "HIGH" },
            },
        }),
    });
    return { status: response.status, data: yield response.text() };
});
/**
 * Send an alert to every registered iPhone and Android for this user. Never throws.
 * @param {string} userId
 * @param {{ title?: string, body: string, data?: Record<string, unknown>, badge?: number }} msg
 */
function sendNativePush(userId, msg) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        if (!userId || !(msg === null || msg === void 0 ? void 0 : msg.body))
            return { sent: 0 };
        const apns = (0, exports.nativePushConfigured)();
        const fcm = (0, exports.fcmConfigured)();
        if (!apns && !fcm)
            return { sent: 0 };
        try {
            const devices = yield DeviceToken_model_1.default.find({
                userId: String(userId),
                platform: { $in: ["ios", "android"] },
            }).lean();
            if (!devices.length)
                return { sent: 0 };
            const payload = Object.assign({ aps: Object.assign(Object.assign({ alert: { title: msg.title || "Angelpage", body: String(msg.body).slice(0, 240) }, sound: "default" }, (typeof msg.badge === "number" ? { badge: msg.badge } : {})), { "thread-id": ((_a = msg.data) === null || _a === void 0 ? void 0 : _a.type) ? String(msg.data.type) : "angelpage" }) }, (msg.data || {}));
            let sent = 0;
            for (const d of devices) {
                if (d.platform === "android") {
                    if (!fcm)
                        continue;
                    const r = yield sendFcm(d, msg);
                    if (r.status === 200)
                        sent += 1;
                    if (r.status === 404 && /UNREGISTERED|NOT_FOUND/.test(r.data)) {
                        yield DeviceToken_model_1.default.deleteOne({ _id: d._id });
                    }
                    continue;
                }
                if (!apns)
                    continue;
                const r = yield sendOne(d, payload);
                if (r.status === 200)
                    sent += 1;
                if (r.status === 410 || (r.status === 400 && /BadDeviceToken|DeviceTokenNotForTopic/.test(r.data))) {
                    yield DeviceToken_model_1.default.deleteOne({ _id: d._id });
                }
            }
            return { sent };
        }
        catch (e) {
            console.error("[push] send failed:", (e === null || e === void 0 ? void 0 : e.message) || e);
            return { sent: 0 };
        }
    });
}
/** Short title per notification type, shown above the message on the lock screen. */
const titleForType = type => ({
    NEW_MESSAGE: "New message",
    FAVORITE_MARKED: "Someone saved your item",
    PRODUCT_PURCHASED: "Order confirmed",
    PRODUCT_SHIPPED: "Your order is on the way",
    PRODUCT_DELIVERED: "Delivered",
    PRODUCT_SOLD_SUCCESS: "You made a sale",
    PRODUCT_ASSIGNED_TO_CHARITY: "New item for your charity",
    NEW_PRODUCT_POSTED: "New listing",
    ESCROW_HOLD: "Payment held safely",
    ESCROW_RELEASED: "Funds released",
    PAYMENT_RELEASE: "Payout sent",
    PRICE_DROP: "Price drop",
    BACK_IN_STOCK: "Back in stock",
    DEAL_ALERT: "New deals",
})[type] || "Angelpage";
exports.titleForType = titleForType;
