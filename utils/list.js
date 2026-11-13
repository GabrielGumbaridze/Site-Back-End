export function searchFilter(search, fields) {
	if (typeof search !== "string" || !search.trim()) return null;
	const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const regex = new RegExp(escaped, "i");
	return { $or: fields.map((field) => ({ [field]: regex })) };
}

export async function findList(Model, { filter = {}, query, searchFields = [], sort = { createdAt: -1 }, populate } = {}) {
	const conditions = [filter];
	const search = searchFilter(query?.search, searchFields);
	if (search) conditions.push(search);
	const combined = conditions.length > 1 ? { $and: conditions } : filter;

	const sortOptions = sort;
	const find = Model.find(combined).sort(sortOptions);
	if (populate) find.populate(populate);

	if (query?.page === undefined) return find;

	const page = Number.parseInt(query.page, 10);
	const limit = Number.parseInt(query.limit || "10", 10);
	if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
		const error = new Error("page must be positive and limit must be between 1 and 100");
		error.status = 400;
		throw error;
	}

	const [items, total] = await Promise.all([
		find.skip((page - 1) * limit).limit(limit),
		Model.countDocuments(combined),
	]);
	return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}
