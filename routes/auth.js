import express from "express";
import User from "../models/user.js";
import { createToken } from "../middleware/auth.js";
import { hashPassword, verifyPassword } from "../utils/passwords.js";

const router = express.Router();

router.post("/register", async (req, res) => {
	const body = req.body || {};
	const name = typeof body.name === "string" ? body.name.trim() : "";
	const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
	const password = typeof body.password === "string" ? body.password : "";
	if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
		return res.status(400).json({ message: "Name, valid email, and a password of at least 8 characters are required" });
	}

	try {
		const user = await User.create({ name, email, password: await hashPassword(password) });
		return res.status(201).json({ user: { id: user._id, name: user.name, email: user.email, role: user.role } });
	} catch (error) {
		if (error.code === 11000) return res.status(409).json({ message: "An account with this email already exists" });
		throw error;
	}
});

router.post("/login", async (req, res) => {
	const body = req.body || {};
	const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
	const password = typeof body.password === "string" ? body.password : "";
	const user = await User.findOne({ email }).select("+password");
	if (!user || !(await verifyPassword(password, user.password))) {
		return res.status(401).json({ message: "Email or password is incorrect" });
	}
	if (user.isBlocked) return res.status(403).json({ message: "Account is blocked" });

	res.json({
		token: createToken(user),
		user: { id: user._id, name: user.name, email: user.email, role: user.role },
	});
});

export default router;
