import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);

export async function hashPassword(password) {
	const salt = randomBytes(16).toString("hex");
	const hash = await scrypt(password, salt, 64);
	return `scrypt$${salt}$${hash.toString("hex")}`;
}

export async function verifyPassword(password, storedHash) {
	const [algorithm, salt, hashHex] = storedHash.split("$");
	if (algorithm !== "scrypt" || !salt || !hashHex) return false;
	const expected = Buffer.from(hashHex, "hex");
	const actual = await scrypt(password, salt, expected.length);
	return actual.length === expected.length && timingSafeEqual(actual, expected);
}
