import express from "express";
import Product from "../models/product.js";
import { findList } from "../utils/list.js";
import { requireAdminForInactiveProducts } from "../middleware/auth.js";
import { configureCloudinary } from "../utils/cloudinary.js";

const router = express.Router();

router.get("/", requireAdminForInactiveProducts, async (req, res) => {
	const filter = {};
	if (req.query.includeInactive !== "true") filter.isActive = true;
	if (req.query.category) filter.category = req.query.category;
	if (req.query.minPrice !== undefined) {
		const minPrice = Number(req.query.minPrice);
		if (!Number.isFinite(minPrice) || minPrice < 0) return res.status(400).json({ message: "minPrice must be a non-negative number" });
		filter.price = { ...filter.price, $gte: minPrice };
	}
	if (req.query.maxPrice !== undefined) {
		const maxPrice = Number(req.query.maxPrice);
		if (!Number.isFinite(maxPrice) || maxPrice < 0) return res.status(400).json({ message: "maxPrice must be a non-negative number" });
		filter.price = { ...filter.price, $lte: maxPrice };
	}
	if (req.query.isActive !== undefined) {
		if (!["true", "false"].includes(req.query.isActive)) return res.status(400).json({ message: "isActive must be true or false" });
		filter.isActive = req.query.isActive === "true";
	}
	if (filter.price?.$gte !== undefined && filter.price?.$lte !== undefined && filter.price.$gte > filter.price.$lte) {
		return res.status(400).json({ message: "minPrice cannot be greater than maxPrice" });
	}
	const sortFields = { newest: { createdAt: -1 }, oldest: { createdAt: 1 }, price: { price: 1 }, "-price": { price: -1 }, name: { name: 1 }, "-name": { name: -1 } };
	const sort = sortFields[req.query.sort] || sortFields.newest;

	const products = await findList(Product, {
		filter,
		query: req.query,
		searchFields: ["name", "description"],
		sort,
		populate: { path: "category", select: "name slug" },
	});
	res.json(products);
});

router.get("/:id", async (req, res) => {
	const product = await Product.findById(req.params.id).populate("category", "name slug");
	if (!product || !product.isActive) return res.status(404).json({ message: "Product not found" });
	res.json(product);
});

router.post("/", async (req, res) => {
	const product = await Product.create(req.body);
	await product.populate("category", "name slug");
	res.status(201).json(product);
});

router.put("/:id", async (req, res) => {
	const product = await Product.findByIdAndUpdate(req.params.id, req.body, {
		returnDocument: "after",
		runValidators: true,
	}).populate("category", "name slug");
	if (!product) return res.status(404).json({ message: "Product not found" });
	res.json(product);
});

router.delete("/:id", async (req, res) => {
	const product = await Product.findById(req.params.id);
	if (!product) return res.status(404).json({ message: "Product not found" });
	const cloudinary = (product.images || []).some((image) => image.publicId) ? configureCloudinary() : null;
	for (const image of product.images || []) {
		if (image.publicId) await cloudinary.uploader.destroy(image.publicId);
	}
	await product.deleteOne();
	res.json({ message: "Product deleted" });
});

export default router;
