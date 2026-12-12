import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import { pathToFileURL } from "node:url";
import categoryRoutes from "./routes/categories.js";
import productRoutes from "./routes/products.js";
import uploadRoutes from "./upload.js";
import authRoutes from "./routes/auth.js";
import adminRoutes from "./routes/admin.js";
import { adminForChanges } from "./middleware/auth.js";

const cartRoutes = require("./routes/carts");
app.use("/api/carts", requireAuth, cartRoutes);

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
const configuredClientOrigins = (process.env.CLIENT_URL || "")
	.split(",")
	.map((origin) => origin.trim())
	.filter(Boolean);
const allowedOrigins = new Set([
	"http://localhost:5173",
	"https://myidea-front-end.vercel.app",
	...configuredClientOrigins.filter((origin) => origin !== "*"),
]);
const allowAnyOrigin = configuredClientOrigins.includes("*");
app.use(cors({
	origin(origin, callback) {
		if (!origin || allowAnyOrigin || allowedOrigins.has(origin)) {
			callback(null, true);
			return;
		}
		callback(new Error("Not allowed by CORS"));
	},
}));
app.use(express.json());

// Connect to MongoDB Atlas on demand.
// If a previous attempt failed, the next call tries again instead of staying disconnected.
let connecting = null;

async function connectDB() {
	if (mongoose.connection.readyState === 1) return;
	if (!connecting) {
		connecting = mongoose
			.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 })
			.finally(() => {
				connecting = null;
			});
	}
	await connecting;
}

// Try once at startup so the terminal shows the result
connectDB()
	.then(() => console.log("MongoDB connected"))
	.catch((err) => console.error("MongoDB connection error:", err.message));

// Health endpoint: confirms server + DB status
app.get("/health", async (req, res) => {
	try {
		await connectDB();
		res.json({
			status: "ok",
			database: "connected",
			timestamp: new Date().toISOString(),
		});
	} catch (err) {
		res.json({
			status: "ok",
			database: "disconnected",
			error: err.message,
			timestamp: new Date().toISOString(),
		});
	}
});

app.use("/api", async (req, res, next) => {
	await connectDB();
	next();
});

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/categories", adminForChanges, categoryRoutes);
app.use("/api/products", adminForChanges, productRoutes);
app.use("/api/uploads", adminForChanges, uploadRoutes);

app.use((req, res) => {
	res.status(404).json({ message: "Route not found" });
});

app.use((err, req, res, next) => {
	if (Number.isInteger(err.status) && err.status >= 400 && err.status < 500) {
		return res.status(err.status).json({ message: err.message });
	}
	if (err.name === "ValidationError") {
		return res.status(400).json({ message: err.message });
	}
	if (err.name === "CastError") {
		return res.status(400).json({ message: "Invalid value" });
	}
	if (err.code === 11000) {
		return res.status(409).json({ message: "Already exists" });
	}
	if (err.type === "entity.parse.failed" || err.status === 400) {
		return res.status(400).json({ message: "Not valid JSON" });
	}

	console.error("Request error:", err);
	res.status(500).json({ message: "Something went wrong" });
});

// Locally: node server.js starts the server. On Vercel the file is imported instead.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	app.listen(PORT, () => {
		console.log(`Server running on http://localhost:${PORT}`);
	});
}

export default app;