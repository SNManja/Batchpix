import { avatarUrl } from "../avatars/repository.js";
import { computePresetHash } from "../utils/presetHash.js";

export async function insertPreset(
	db,
	creator_id,
	name,
	description,
	pipeline,
) {
	const hash = computePresetHash({ name, pipeline });

	try {
		const [row] = await db("presets")
			.insert({
				creator_id,
				name: name.trim(),
				description: description ?? null,
				pipeline,
				hash,
			})
			.returning("id");

		return row.id;
	} catch (err) {
		// Unique violation en Postgres
		if (err.code === "23505") {
			throw new Error("DUPLICATE_PRESET");
		}

		throw err;
	}
}

const PRESET_SELECT = [
	"presets.id",
	"presets.creator_id",
	"presets.name",
	"presets.description",
	"presets.created_at",
	"users.username as creator_name",
	"user_avatars.revision as avatar_revision",
];
const SORT_WHITELIST = new Set(["created_at", "votes", "name"]);

export const periods = new Map([
	["all", null], ["24h", "24 hours"], ["7d", "7 days"], ["30d", "30 days"], ["year", "1 year"],
]);

function likeCounts(db, interval) {
	return [
		db.raw("count(*)::int as total"),
		interval
			? db.raw("count(*) filter (where created_at >= now() - ?::interval)::int as recent", [interval])
			: db.raw("count(*)::int as recent"),
	];
}

export async function setPresetLike(db, preset_id, user_id, liked, period) {
	return db.transaction(async trx => {
		const preset = await trx("presets").where({ id: preset_id }).forUpdate().first("id");
		if (!preset) return null;
		const key = { preset_id, user_id };
		if (liked) await trx("preset_likes").insert(key).onConflict(["user_id", "preset_id"]).ignore();
		else await trx("preset_likes").where(key).del();
		const interval = periods.get(period);
		const row = await trx("preset_likes").where({ preset_id })
			.select(...likeCounts(trx, interval), interval
				? trx.raw("coalesce(bool_or(user_id = ? and created_at >= now() - ?::interval), false) as recent_vote", [user_id, interval])
				: trx.raw("?::boolean as recent_vote", [liked]))
			.first();
		return { liked, votes: row.total, period_votes: row.recent, liked_in_period: row.recent_vote };
	});
}

function buildPresetsQuery(
	db,
	{
		q = "",
		sort = "created_at",
		order = "desc",
		page = 1,
		limit = 20,
		creator_id,
		viewer = null,
		likedOnly = false,
		period = "all",
	} = {},
) {
	const interval = periods.get(period);
	const totals = db("preset_likes").groupBy("preset_id").select("preset_id", ...likeCounts(db, interval));
	const qb = db("presets")
		.leftJoin(totals.as("counts"), "counts.preset_id", "presets.id")
		.leftJoin("preset_likes as mine", function () {
			this.on("mine.preset_id", "presets.id").andOnVal("mine.user_id", viewer);
		})
		.select(interval
			? db.raw("coalesce(mine.created_at >= now() - ?::interval, false) as liked_in_period", [interval])
			: db.raw("mine.user_id is not null as liked_in_period"))
		.select(db.raw("coalesce(counts.total, 0) as votes, coalesce(counts.recent, 0) as period_votes, mine.user_id is not null as liked"))
		.leftJoin("users", "presets.creator_id", "users.id")
		.leftJoin("user_avatars","presets.creator_id","user_avatars.user_id")
		.select(PRESET_SELECT);

	if (likedOnly) qb.whereNotNull("mine.user_id").orderBy("mine.created_at", "desc");
	if (creator_id) qb.where("presets.creator_id", creator_id);

	const qTrim = typeof q === "string" ? q.trim() : "";
	if (qTrim) {
		const pattern = `%${qTrim}%`;
		qb.where((b) =>
			b
				.whereILike("presets.name", pattern)
				.orWhereILike("presets.description", pattern),
		);
	}

	const safeSort = SORT_WHITELIST.has(sort) ? sort : "created_at";
	const safeOrder = String(order).toLowerCase() === "asc" ? "asc" : "desc";
	const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);
	const safePage = Math.max(Number(page) || 1, 1);
	const offset = (safePage - 1) * safeLimit;

	qb.orderBy(safeSort === "votes" ? "period_votes" : `presets.${safeSort}`, safeOrder);
	if (safeSort === "votes") qb.orderBy("presets.created_at", "desc");
	return qb
		.orderBy("presets.id", "desc")
		.limit(safeLimit)
		.offset(offset);
}

async function getGeneralPaginationInfo(
	db,
	{ q = "", page = 1, limit = 20, likedOnly, viewer } = {},
	creator_id = null,
) {
	const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);
	const safePage = Math.max(Number(page) || 1, 1);

	const countQuery = db("presets").count("* as total");

	if (likedOnly) countQuery.whereIn("id", db("preset_likes").select("preset_id").where({ user_id: viewer }));
	if (creator_id !== null) {
		countQuery.where({ creator_id });
	}

	const qTrim = typeof q === "string" ? q.trim() : "";
	if (qTrim) {
		const pattern = `%${qTrim}%`;
		countQuery.where((b) =>
			b.whereILike("name", pattern).orWhereILike("description", pattern),
		);
	}

	const row = await countQuery.first();
	const total = Number(row?.total ?? 0);

	return {
		page: safePage,
		limit: safeLimit,
		total,
		totalPages: Math.ceil(total / safeLimit),
		hasNext: safePage * safeLimit < total,
		hasPrev: safePage > 1,
	};
}

async function listPresets(db, query) {
	const rows = await buildPresetsQuery(db, query);
	return rows.map(({avatar_revision,...preset})=>({...preset,creator_avatar_url:avatarUrl(preset.creator_id,avatar_revision)}));
}

export async function fetchPresets(db, query) {
	return {
		items: await listPresets(db, query),
		pagination: { ...(await getGeneralPaginationInfo(db, query)) },
	};
}

export async function fetchPresetsByCreator(db, creator_id, query) {
	return {
		items: await listPresets(db, { ...query, creator_id }),
		pagination: {
			...(await getGeneralPaginationInfo(db, query, creator_id)),
		},
	};
}

export async function fetchPresetPipelineById(db, id) {
	const row = await db("presets").select(["pipeline"]).where({ id }).first();
	return row?.pipeline ?? null;
}

export async function deletePresetByOwner(db, presetId, userId) {
	return db("presets").where({ id: presetId, creator_id: userId }).del();
}
