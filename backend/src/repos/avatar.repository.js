export function findAvatar(db, userId) {
	return db("user_avatars").where({ user_id: userId }).first("provider", "version", "config");
}

export async function upsertAvatar(trx, userId, metadata) {
	const [row] = await trx("user_avatars")
		.insert({ user_id: userId, ...metadata })
		.onConflict("user_id")
		.merge({
			...metadata,
			revision: trx.raw("user_avatars.revision + 1"),
			updated_at: trx.fn.now(),
		})
		.returning("revision");
	return row.revision;
}
