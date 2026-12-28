import { profile, saveAvatar } from "../avatars/repository.js";
export async function changeUsername(db, id, username, avatar) {
	// Lock this account until the check and write finish, including concurrent tabs.
	return db.transaction(async (trx) => {
		const user = await trx("users").where({ id }).forUpdate().first();
		if (!user) return null;
		if (!user.username && !avatar) return { error: "AVATAR_REQUIRED" };
		if (user.username && avatar) return { error: "USE_AVATAR_ENDPOINT" };
		if (user.username === username) return { user: await profile(trx,user) };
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
		if (!user.username) await saveAvatar(trx,id,avatar);
		return { user: await profile(trx,updated) };
	});
}
