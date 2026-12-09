import { Request, Response } from "express";
import Product from "../../models/Product.model"; 
import Charity from "../../models/Charity.model"; 
import { marketFilter, requestMarket } from "../../utils/productMarket.js";

export const getSearchSuggestions = async (req: Request, res: Response) => {
	const { query } = req.query;

	if (!query || typeof query !== "string") {
		return res.status(400).json({ message: "Invalid query parameter" });
	}

	// escape user input: raw regex can throw or be very slow
	const q = query.trim().slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	try {
		// live products only (drafts and removed items stay private), in the shopper's market
		const products = await Product.find({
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
				marketFilter(requestMarket(req)) || {},
			],
		})
			.select("_id name category subcategory brand")
			.limit(10);

		// Search for charities by charityName, storefrontId, or charityID
		const charities = await Charity.find({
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
	} catch (error) {
		console.error("Error fetching search suggestions:", error);
		res.status(500).json({ message: "Internal server error" });
	}
};
