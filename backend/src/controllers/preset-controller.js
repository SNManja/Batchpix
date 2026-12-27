import { validateSessionId } from "../services/sessions.services.js";
import {
	deletePresetByOwner,
	periods,
	setPresetLike,
	fetchPresetPipelineById,
	fetchPresets,
	fetchPresetsByCreator,
} from "../repos/preset.repository.js";
import { InvalidPipeline, validateAndCreatePreset } from "../services/presets.services.js";

function parsePresetsQuery(request) {
	const limit = Number.parseInt(request.query.limit, 10);
	const sort = request.query.sort ?? "created_at";
	const order = (request.query.order ?? "DESC").toUpperCase();
	const q = (request.query.q ?? "").trim();

	// <-- added: parse page param (1-based) and validate
	const rawPage = request.query.page;
	let page = 1;
	if (typeof rawPage !== "undefined") {
		const p = Number.parseInt(rawPage, 10);
		if (!Number.isFinite(p) || p < 1)
			throw new Error(`INVALID_PAGE:${String(rawPage)}`);
		page = p;
	}

	const safeLimit = Number.isFinite(limit) ? limit : 20;
	if (safeLimit < 1 || safeLimit > 50)
		throw new Error(`INVALID_LIMIT:${safeLimit}`);

	const SORT_WHITELIST = new Set(["name", "created_at", "votes"]);
	if (!SORT_WHITELIST.has(sort)) throw new Error(`INVALID_SORT:${sort}`);

	if (order !== "ASC" && order !== "DESC")
		throw new Error(`INVALID_ORDER:${order}`);

	const period = request.query.period ?? "all";
	if (!periods.has(period)) throw new Error("INVALID_PERIOD");
	return { q, sort, order, limit: safeLimit, page, period, viewer: request.user?.id };
}

export async function updateLike(request, reply) {
	const period = request.query.period ?? "all";
	if (!periods.has(period)) return reply.code(400).send({ error: "INVALID_PERIOD" });
	const result = await setPresetLike(request.server.db, request.params.id, request.user.id, request.method === "PUT", period);
	if (!result) return reply.code(404).send({ error: "Preset not found" });
	return reply.send(result);
}

export async function getPresets(request, reply, likedOnly = false) {
	const { db } = request.server;

	let query;
	try {
		query = parsePresetsQuery(request);
	} catch (e) {
		const [kind, val] = String(e.message).split(":");
		return reply.code(400).send({ error: `${kind} ${val ?? ""}`.trim() });
	}

	try {
		query.likedOnly = likedOnly;
		query.viewer = request.user?.id ?? await validateSessionId(db, request.cookies?.session_id);
		reply.header("Cache-Control", "private, no-store");
		const { items, pagination } = await fetchPresets(db, query);
		return reply.send({ items, pagination });
	} catch (e) {
		return reply.code(500).send({ error: "Failed to fetch presets" });
	}
}

export async function getUserPresets(request, reply) {
	const { db } = request.server;

	let query;
	try {
		query = parsePresetsQuery(request);
	} catch (e) {
		const [kind, val] = String(e.message).split(":");
		return reply.code(400).send({ error: `${kind} ${val ?? ""}`.trim() });
	}

	try {
		const { items, pagination } = await fetchPresetsByCreator(
			db,
			request.user.id,
			query,
		);
		return reply.send({ items, pagination });
	} catch (e) {
		return reply.code(500).send({ error: "Failed to fetch presets" });
	}
}

export async function createPreset(request, reply) {
	const { db } = request.server;

	const { name, description, pipeline } = request.body || {};

	if (!name || !pipeline) {
		return reply.code(400).send({ error: "Missing required fields" });
	}

	try {
		const { id, issues } = await validateAndCreatePreset(
			db,
			request.server.validatePresetPipeline,
			request.user.id,
			name,
			description,
			pipeline,
		);
		return reply.code(201).send(issues.length ? { id, issues } : { id });
	} catch (error) {
		if (error.message === "DUPLICATE_PRESET") {
			return reply.code(409).send({ error: "Preset already exists" });
		}

		if (error instanceof InvalidPipeline) {
			return reply.code(400).send({ error: error.message, issues: error.issues });
		}
		return reply
			.code(500)
			.send({ error: "Failed to create preset: " + error.message });
	}
}

export async function getPipelineFromPresetID(request, reply) {
	const { db } = request.server;
	const { id } = request.params;

	if (!id) {
		return reply.code(400).send({ error: "Missing preset ID" });
	}

	try {
		const pipeline = await fetchPresetPipelineById(db, id);
		if (!pipeline) {
			return reply.code(404).send({ error: "Preset not found" });
		}
		return reply.send({ pipeline });
	} catch (error) {
		return reply.code(500).send({ error: "Failed to fetch pipeline" });
	}
}

export async function deletePreset(request, reply) {
	const deleted = await deletePresetByOwner(
		request.server.db,
		request.params.id,
		request.user.id,
	);
	if (!deleted) return reply.code(404).send({ error: "Preset not found" });
	return reply.code(204).send();
}
