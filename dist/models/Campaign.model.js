"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importDefault(require("mongoose"));
/**
 * A seasonal or event shopping campaign: religious festivals (Eid, Puja, Diwali,
 * Christmas, Hanukkah), public holidays (July 4, Canada Day, bank holidays) and
 * shopping moments (Black Friday, back to school). Built-in ones are seeded from
 * the calendar; admins can edit dates (e.g. once Eid is confirmed by moon
 * sighting), switch them off or add their own.
 */
const campaignSchema = new mongoose_1.default.Schema({
    key: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    kind: { type: String, enum: ["religious", "national", "shopping", "seasonal", "community"], default: "seasonal" },
    /** US, CA, GB; empty = every market */
    markets: [{ type: String, enum: ["US", "CA", "GB"] }],
    eventDate: { type: Date, required: true },
    startsAt: { type: Date, required: true, index: true },
    endsAt: { type: Date, required: true, index: true },
    headline: { type: String, default: "" },
    blurb: { type: String, default: "" },
    greeting: { type: String, default: "" },
    pushMessage: { type: String, default: "" },
    dateNote: { type: String, default: "" },
    keywords: [{ type: String }],
    categories: [{ type: String }],
    theme: {
        accent: { type: String, default: "#611192" },
        tint: { type: String, default: "#F5EEFA" },
    },
    active: { type: Boolean, default: true },
    builtIn: { type: Boolean, default: false },
    announcedAt: { type: Date },
}, { timestamps: true });
exports.default = mongoose_1.default.models.Campaign || mongoose_1.default.model("Campaign", campaignSchema);
