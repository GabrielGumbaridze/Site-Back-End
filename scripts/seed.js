import dotenv from "dotenv";
import mongoose from "mongoose";
import Category from "../models/category.js";
import Product from "../models/product.js";
import User from "../models/user.js";
import { hashPassword } from "../utils/passwords.js";
import { configureCloudinary } from "../utils/cloudinary.js";

dotenv.config();

const imageUrls = [
	"https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1000&q=85",
	"https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1000&q=85",
	"https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1000&q=85",
	"https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1000&q=85",
	"https://images.unsplash.com/photo-1508614589041-895b88991e3e?auto=format&fit=crop&w=1000&q=85",
];

async function seed() {
	try {
		if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required");
		const cloudinary = configureCloudinary();
		await mongoose.connect(process.env.MONGO_URI);
		const categoryData = [
			{ name: "Motors", slug: "motors" },
			{ name: "Controllers", slug: "controllers" },
			{ name: "Frames", slug: "frames" },
		];
		const categories = await Promise.all(categoryData.map(({ name, slug }) =>
			Category.findOneAndUpdate({ slug }, { name, slug }, { upsert: true, new: true, setDefaultsOnInsert: true }),
		));
		const uploadedImages = [];
		for (let index = 0; index < 25; index += 1) {
			const upload = await cloudinary.uploader.upload(imageUrls[index % imageUrls.length], {
				folder: "Site-Back-End/products",
				public_id: `rotorlab-seed-${String(index + 1).padStart(3, "0")}`,
				overwrite: true,
			});
			uploadedImages.push({ url: upload.secure_url, publicId: upload.public_id });
		}
		const products = Array.from({ length: 25 }, (_, index) => {
			const category = categories[index % categories.length];
			const group = category.name.slice(0, -1);
			return {
				name: `${group} ${String(index + 1).padStart(2, "0")}`,
				description: `Reliable ${category.name.toLowerCase()} for FPV and racing drone builds.`,
				price: 29 + ((index * 17) % 121),
				stock: 5 + ((index * 7) % 36),
				sku: `ROTOR-${String(index + 1).padStart(3, "0")}`,
				category: category._id,
				images: [uploadedImages[index % uploadedImages.length]],
				isActive: true,
			};
		});
		await Product.bulkWrite(products.map((product) => ({
			updateOne: {
				filter: { sku: product.sku },
				update: { $set: product },
				upsert: true,
			},
		})));

		const canSeedUsers = process.env.SEED_PASSWORD?.length >= 8 && process.env.JWT_SECRET?.length >= 32;
		if (canSeedUsers) {
			const password = await hashPassword(process.env.SEED_PASSWORD);
			const users = [
				{ name: "RotorLab Admin", email: "admin@example.com", password, role: "admin" },
				{ name: "Nika Beridze", email: "nika@example.com", password, role: "customer" },
				{ name: "Mariam Lomidze", email: "mariam@example.com", password, role: "customer" },
				{ name: "Giorgi Maisuradze", email: "giorgi@example.com", password, role: "customer" },
			];
			await Promise.all(users.map(({ email, ...user }) => User.updateOne(
				{ email },
				{ $set: { ...user, email, isBlocked: false } },
				{ upsert: true, setDefaultsOnInsert: true },
			)));
			console.log("Done: seeded 3 categories, 25 products with Cloudinary images, and 4 test users");
		} else {
			console.log("Catalog seeded: 3 categories and 25 products with Cloudinary images.");
			console.warn("Skipped test users. Configure SEED_PASSWORD (8+ characters) and JWT_SECRET (32+ characters), then rerun the seed.");
		}
	} catch (error) {
		console.error("Seed failed:", error);
		process.exitCode = 1;
	} finally {
		await mongoose.disconnect();
	}
}

seed();
