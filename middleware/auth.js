import { createHmac, timingSafeEqual } from "node:crypto";
import User from "../models/user.js";

function getSecret() {
	const secret = process.env.JWT_SECRET;
	if (!secret || secret.length < 32) throw new Error("JWT_SECRET must be configured with at least 32 characters");
	return secret;
}

function sign(payload) {
	const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
	const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
	const content = `${header}.${body}`;
	const signature = createHmac("sha256", getSecret()).update(content).digest("base64url");
	return `${content}.${signature}`;
}

export function createToken(user) {
	return sign({
		sub: user._id.toString(),
		role: user.role,
		exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
	});
}

function verify(token) {
	const parts = token.split(".");
	if (parts.length !== 3) return null;

	const content = `${parts[0]}.${parts[1]}`;
	const expected = createHmac("sha256", getSecret()).update(content).digest();
	let actual;
	try {
		actual = Buffer.from(parts[2], "base64url");
	} catch {
		return null;
	}
	if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

	try {
		const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
		if (!payload.sub || !["admin", "customer"].includes(payload.role) || payload.exp <= Date.now() / 1000) {
			return null;
		}
		return payload;
	} catch {
		return null;
	}
}

async function authenticatedUser(req) {
	const authorization = req.get("authorization") || "";
	const match = authorization.match(/^Bearer\s+(.+)$/i);
	if (!match) return { error: "Authentication required", status: 401 };

	const payload = verify(match[1]);
	if (!payload) return { error: "Invalid or expired token", status: 401 };

	const user = await User.findById(payload.sub).select("isBlocked");
	if (!user) return { error: "Invalid or expired token", status: 401 };
	if (user.isBlocked) return { error: "Account is blocked", status: 403 };
	return { user: { id: payload.sub, role: payload.role } };
}

export async function requireAuth(req, res, next) {
	try {
		const result = await authenticatedUser(req);
		if (result.error) return res.status(result.status).json({ message: result.error });
		req.user = result.user;
		next();
	} catch (error) {
		next(error);
	}
}

export async function adminForChanges(req, res, next) {
	if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

	try {
		const result = await authenticatedUser(req);
		if (result.error) return res.status(result.status).json({ message: result.error });
		if (result.user.role !== "admin") {
			return res.status(403).json({ message: "Admin access required" });
		}
		req.user = result.user;
		next();
	} catch (error) {
		next(error);
	}
}

export function requireAdmin(req, res, next) {
	if (req.user?.role !== "admin") {
		return res.status(403).json({ message: "Admin access required" });
	}
	next();
}

export function requireAdminForInactiveProducts(req, res, next) {
	if (req.query.includeInactive !== "true") return next();
	requireAuth(req, res, (error) => {
		if (error) return next(error);
		requireAdmin(req, res, next);
	});
}
