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
/**
 * Sample content so the site never looks empty:
 *   - 66 products, 6 in each of the 11 shop categories
 *   - 39 more showing every way an item is sold, 13 per region (US $, UK £,
 *     Canada CA$): Amazon, eBay, charity shop, independent seller, Angelpage,
 *     several with a "was" price (see seed/demo/demo-products-mix.json)
 *   - 44 events, 4 in each of 11 topics (appeals, votes, live sessions, in-person days)
 *   - 9 reels
 *
 *   npm run seed:demo            add or refresh the samples
 *   npm run seed:demo -- --remove  delete every sample (and nothing else)
 *
 * Everything is flagged `isDemo: true`:
 *   - the product page shows a "Sample listing" label
 *   - sample products can't be added to a basket; sample Amazon/eBay items
 *     open that store's search, not a specific listing
 *   - sample events can't take donations
 * Samples are posted as Angelpage (the first admin), never in a real
 * charity's name. Images and videos are served by the frontend from
 * /public/demo (see scripts/demo in the frontend repo).
 *
 * Upserts by slug, so running it again only refreshes the samples. Event
 * dates are relative to the moment you run it, so re-run to keep them fresh.
 */
const mongoose = require("mongoose");
const dotenv = require("dotenv");
dotenv.config();
const { syncDemo, removeAll } = require("./utils/demoContent");
function main() {
    return __awaiter(this, void 0, void 0, function* () {
        const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
        if (!uri) {
            console.error("Missing MONGODB_URI / MONGO_URI");
            process.exit(1);
        }
        yield mongoose.connect(uri);
        try {
            if (process.argv.includes("--remove")) {
                yield removeAll();
                return;
            }
            const res = yield syncDemo();
            if (res.skipped) {
                console.error("No admin account found. Create an admin first, then run this again.");
                process.exitCode = 1;
                return;
            }
            const fmt = t => `${t.created} new, ${t.updated} refreshed`;
            console.log(`Products: ${fmt(res.products)}\nEvents:   ${fmt(res.events)}\nReels:    ${fmt(res.reels)}`);
            console.log("Remove them any time with: npm run seed:demo -- --remove");
        }
        finally {
            yield mongoose.disconnect();
        }
    });
}
if (require.main === module) {
    main().catch(err => {
        console.error(err);
        process.exit(1);
    });
}
module.exports = { main, removeAll };
