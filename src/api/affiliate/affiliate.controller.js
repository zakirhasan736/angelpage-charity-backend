import mongoose from "mongoose";
import AffiliateConnection from "../../models/AffiliateConnection.model.js";
import {
	encryptSecret,
	decryptSecret,
	maskSecret,
} from "../../utils/credentialCrypto.js";
import {
	fetchAffiliateApi,
	mapAffiliateApiResponse,
} from "../../services/affiliateApiMapper.service.js";
import {
	importAffiliateProducts,
	listAffiliateProducts,
	updateAffiliateProduct,
	removeAffiliateProduct,
} from "../../services/affiliateImport.service.js";
import { fetchEbayCuratedFeed } from "../../services/ebayAffiliate.service.js";
import { enqueueJob } from "../../services/jobQueue.service.js";
import { isAdminRole } from "../../constants/adminRoles.js";
import { canonicalCategory, mapToShopCategory } from "../../utils/shopCategory.js";
import { cleanPublicUrl } from "../../utils/safeOutboundUrl.js";

function resolveOwner(req) {
	const { userId, role, charityId, permissions = [] } = req.user;
	if (role === "CHARITY" || role === "USER") {
		return { ownerId: userId, ownerRole: role };
	}
	// Charity staff with the Listings permission manage their charity's affiliate feeds
	if (role === "CHARITY_STAFF" && charityId && permissions.includes("listings")) {
		return { ownerId: charityId, ownerRole: "CHARITY" };
	}
	if (isAdminRole(role)) {
		return { ownerId: userId, ownerRole: "ADMIN" };
	}
	return null;
}

function sanitizeConnection(doc) {
	const c = doc.toObject ? doc.toObject() : doc;
	delete c.apiKeyEncrypted;
	return {
		...c,
		hasApiKey: Boolean(doc.apiKeyEncrypted),
		apiKeyPreview: doc.apiKeyEncrypted ? maskSecret("saved") : "",
	};
}

export const listConnections = async (req, res) => {
	try {
		const owner = resolveOwner(req);
		if (!owner) return res.status(403).json({ error: "Unauthorized" });

		const connections = await AffiliateConnection.find({
			ownerId: owner.ownerId,
			ownerRole: owner.ownerRole,
		}).select("+apiKeyEncrypted");

		res.json({
			success: true,
			connections: connections.map(sanitizeConnection),
		});
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
};

export const createConnection = async (req, res) => {
	try {
		const owner = resolveOwner(req);
		if (!owner) return res.status(403).json({ error: "Unauthorized" });

		const {
			label,
			apiUrl,
			apiKey,
			affiliateId,
			provider,
			fieldMapping,
			itemsPath,
			syncNow,
			defaultCategory,
		} = req.body;

		const isEbay = provider === "ebay";
		if (!isEbay && !apiUrl?.trim()) {
			return res.status(400).json({ error: "API URL is required." });
		}
		if (!isEbay && !cleanPublicUrl(apiUrl)) {
			return res.status(400).json({ error: "Enter a public http(s) API address." });
		}

		const connection = new AffiliateConnection({
			ownerId: owner.ownerId,
			ownerRole: owner.ownerRole,
			label: label || "Affiliate API",
			// eBay uses Angelpage's eBay Partner Network feed; no URL needed
			apiUrl: isEbay ? "https://api.ebay.com/buy/browse/v1" : apiUrl.trim(),
			affiliateId: affiliateId || "",
			provider: provider || "generic",
			fieldMapping: fieldMapping || {},
			itemsPath: itemsPath || "products",
			defaultCategory: canonicalCategory(defaultCategory) || "",
			apiKeyEncrypted: apiKey ? encryptSecret(apiKey) : undefined,
		});
		await connection.save();

		if (syncNow) {
			await enqueueJob("affiliate-import", {
				connectionId: connection._id.toString(),
				ownerId: owner.ownerId,
				ownerRole: owner.ownerRole,
			});
		}

		res.status(201).json({
			success: true,
			connection: sanitizeConnection(connection),
		});
	} catch (error) {
		res.status(400).json({ error: error.message });
	}
};

export const updateConnection = async (req, res) => {
	try {
		const owner = resolveOwner(req);
		if (!owner) return res.status(403).json({ error: "Unauthorized" });
		const connection = await AffiliateConnection.findOne({
			_id: req.params.connectionId,
			ownerId: owner?.ownerId,
			ownerRole: owner?.ownerRole,
		}).select("+apiKeyEncrypted");

		if (!connection) return res.status(404).json({ error: "Connection not found." });

		const {
			label,
			apiUrl,
			apiKey,
			affiliateId,
			fieldMapping,
			itemsPath,
			active,
			defaultCategory,
		} = req.body;
		if (apiUrl && connection.provider !== "ebay" && !cleanPublicUrl(apiUrl)) {
			return res.status(400).json({ error: "Enter a public http(s) API address." });
		}
		if (defaultCategory !== undefined) {
			connection.defaultCategory = canonicalCategory(defaultCategory) || "";
		}
		if (label) connection.label = label;
		if (apiUrl) connection.apiUrl = apiUrl.trim();
		if (affiliateId !== undefined) connection.affiliateId = affiliateId;
		if (fieldMapping) connection.fieldMapping = fieldMapping;
		if (itemsPath) connection.itemsPath = itemsPath;
		if (active !== undefined) connection.active = active;
		if (apiKey) connection.apiKeyEncrypted = encryptSecret(apiKey);

		await connection.save();
		res.json({ success: true, connection: sanitizeConnection(connection) });
	} catch (error) {
		res.status(400).json({ error: error.message });
	}
};

export const deleteConnection = async (req, res) => {
	try {
		const owner = resolveOwner(req);
		if (!owner) return res.status(403).json({ error: "Unauthorized" });
		await AffiliateConnection.deleteOne({
			_id: req.params.connectionId,
			ownerId: owner?.ownerId,
			ownerRole: owner?.ownerRole,
		});
		res.json({ success: true });
	} catch (error) {
		res.status(400).json({ error: error.message });
	}
};

export const testConnection = async (req, res) => {
	try {
		const owner = resolveOwner(req);
		if (!owner) return res.status(403).json({ error: "Unauthorized" });
		// "/connections/new/test" checks an unsaved form before it is saved
		const id = req.params.connectionId || req.body.connectionId;
		const connection = mongoose.isValidObjectId(id)
			? await AffiliateConnection.findOne({
					_id: id,
					ownerId: owner.ownerId,
					ownerRole: owner.ownerRole,
				}).select("+apiKeyEncrypted")
			: null;

		const body = req.body;
		let sample;

		if (body.provider === "ebay" || connection?.provider === "ebay") {
			sample = (await fetchEbayCuratedFeed({ limit: 20 })).map((i) => ({ ...i, name: i.title }));
		} else {
			const apiUrl = body.apiUrl || connection?.apiUrl;
			const apiKey = body.apiKey
				? body.apiKey
				: connection?.apiKeyEncrypted
					? decryptSecret(connection.apiKeyEncrypted)
					: undefined;
			const raw = await fetchAffiliateApi({ apiUrl, apiKey });
			sample = mapAffiliateApiResponse(
				raw,
				body.fieldMapping || connection?.fieldMapping,
				body.itemsPath || connection?.itemsPath || "products",
			);
		}

		// preview where each item would land in the shop
		const fallback = body.defaultCategory || connection?.defaultCategory;
		const preview = sample.slice(0, 3).map((p) => ({
			name: p.name || p.title,
			price: p.price,
			image: p.images?.[0] || p.imageUrl || "",
			shop: mapToShopCategory(p.category, p.name || p.title, fallback),
		}));
		res.json({ success: true, sampleCount: sample.length, sample: preview });
	} catch (error) {
		res.status(400).json({ error: error.message });
	}
};

export const syncConnection = async (req, res) => {
	try {
		const owner = resolveOwner(req);
		if (!owner) return res.status(403).json({ error: "Unauthorized" });
		const connection = await AffiliateConnection.findOne({
			_id: req.params.connectionId,
			ownerId: owner?.ownerId,
			ownerRole: owner?.ownerRole,
		}).select("+apiKeyEncrypted");

		if (!connection) return res.status(404).json({ error: "Connection not found." });

		await enqueueJob("affiliate-import", {
			connectionId: connection._id.toString(),
			ownerId: owner.ownerId,
			ownerRole: owner.ownerRole,
		});

		res.json({ success: true, message: "Import started." });
	} catch (error) {
		res.status(400).json({ error: error.message });
	}
};

export const getAffiliateProducts = async (req, res) => {
	try {
		const owner = resolveOwner(req);
		if (!owner) return res.status(403).json({ error: "Unauthorized" });
		const ownerId =
			req.query.ownerId && isAdminRole(req.user.role)
				? req.query.ownerId
				: owner?.ownerId;

		const products = await listAffiliateProducts(ownerId);
		res.json({ success: true, products });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
};

export const patchAffiliateProduct = async (req, res) => {
	try {
		const owner = resolveOwner(req);
		if (!owner) return res.status(403).json({ error: "Unauthorized" });
		const product = await updateAffiliateProduct(
			owner.ownerId,
			req.params.productId,
			req.body,
		);
		res.json({ success: true, product });
	} catch (error) {
		res.status(400).json({ error: error.message });
	}
};

export const deleteAffiliateProduct = async (req, res) => {
	try {
		const owner = resolveOwner(req);
		if (!owner) return res.status(403).json({ error: "Unauthorized" });
		await removeAffiliateProduct(owner.ownerId, req.params.productId);
		res.json({ success: true });
	} catch (error) {
		res.status(400).json({ error: error.message });
	}
};

export const importEbayFeedAdmin = async (req, res) => {
	try {
		if (!isAdminRole(req.user.role)) {
			return res.status(403).json({ error: "Admin only." });
		}

		const feed = await fetchEbayCuratedFeed({ limit: 50 });
		const result = await importAffiliateProducts({
			ownerId: req.user.userId,
			ownerRole: "ADMIN",
			connection: { affiliateId: process.env.EBAY_AFFILIATE_REFERENCE_ID || "angelpage" },
			products: feed.map((item) => ({
				externalId: item.ebayItemId,
				name: item.title,
				price: item.price,
				images: item.imageUrl ? [item.imageUrl] : [],
				affiliateUrl: item.itemWebUrl,
				category: "", // placed by mapToShopCategory from the title
				checkoutMode: "affiliate_redirect",
				source: "ebay_affiliate",
			})),
		});

		res.json({ success: true, ...result });
	} catch (error) {
		res.status(400).json({ error: error.message });
	}
};

export async function runAffiliateImportJob({ connectionId, ownerId, ownerRole }) {
	const connection = await AffiliateConnection.findById(connectionId).select(
		"+apiKeyEncrypted",
	);
	if (!connection) throw new Error("Connection not found");

	connection.lastSyncStatus = "running";
	await connection.save();

	try {
		const plain = {
			...connection.toObject(),
			apiKey: connection.apiKeyEncrypted
				? decryptSecret(connection.apiKeyEncrypted)
				: undefined,
		};
		const result = await importAffiliateProducts({
			ownerId,
			ownerRole,
			connection: plain,
		});
		connection.lastSyncAt = new Date();
		connection.lastSyncStatus = "success";
		connection.lastImportedCount = result.importedCount;
		connection.lastSyncError = "";
		await connection.save();
		return result;
	} catch (error) {
		connection.lastSyncStatus = "failed";
		connection.lastSyncError = error.message;
		await connection.save();
		throw error;
	}
}
