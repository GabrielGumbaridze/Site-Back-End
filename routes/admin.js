import express from "express";
import Category from "../models/category.js";
import Product from "../models/product.js";
import User from "../models/user.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { findList } from "../utils/list.js";

const router = express.Router();
router.use(requireAuth, requireAdmin);

router.get("/stats", async (req, res) => {
	const [productCount, activeProductCount, categoryCount, customerCount] = await Promise.all([
		Product.countDocuments(),
		Product.countDocuments({ isActive: true }),
		Category.countDocuments(),
		User.countDocuments({ role: "customer" }),
	]);
	res.json({ productCount, activeProductCount, categoryCount, customerCount });
});

router.get("/users", async (req, res) => {
	const users = await findList(User, {
		query: req.query,
		searchFields: ["name", "email"],
		sort: { createdAt: -1 },
	});
	res.json(users);
});

router.patch("/users/:id/role", async (req, res) => {
	if (req.params.id === req.user.id) {
		return res.status(409).json({ message: "You cannot change your own role" });
	}
	const { role } = req.body || {};
	if (!["admin", "customer"].includes(role)) {
		return res.status(400).json({ message: "Role must be admin or customer" });
	}
	const user = await User.findByIdAndUpdate(req.params.id, { role }, { returnDocument: "after", runValidators: true });
	if (!user) return res.status(404).json({ message: "User not found" });
	res.json({ id: user._id, name: user.name, email: user.email, role: user.role, isBlocked: user.isBlocked });
});

router.patch("/users/:id/block", async (req, res) => {
	if (req.params.id === req.user.id) {
		return res.status(409).json({ message: "You cannot block your own account" });
	}
	const { isBlocked } = req.body || {};
	if (typeof isBlocked !== "boolean") {
		return res.status(400).json({ message: "isBlocked must be a boolean" });
	}
	const user = await User.findByIdAndUpdate(
		req.params.id,
		{ isBlocked },
		{ returnDocument: "after", runValidators: true },
	);
	if (!user) return res.status(404).json({ message: "User not found" });
	res.json({ id: user._id, name: user.name, email: user.email, role: user.role, isBlocked: user.isBlocked });
});

export default router;
