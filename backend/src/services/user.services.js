export async function changeUsername(db, id, username) {
	// Lock this account until the check and write finish, including concurrent tabs.
	return db.transaction(async (trx) => {
		const user = await trx("users").where({ id }).forUpdate().first();
		if (!user) return null;
		if (user.username === username) return { user };
		const [{ now }] = await trx.select(trx.raw("clock_timestamp() as now"));
		if (user.username_available_at > now) {
			return { error: "USERNAME_COOLDOWN", availableAt: user.username_available_at };
		}
		const [updated] = await trx("users")
			.where({ id })
			.update({
				username,
				username_available_at: trx.raw("clock_timestamp() + interval '720 hours'"),
			})
			.returning("*");
		return { user: updated };
	});
}
