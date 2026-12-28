import { storeImage } from "./storage.js";

export function avatarUrl(id, revision) {
	return revision ? `/api/avatars/${id}/${revision}.png` : null;
}

export async function profile(db, user) {
	const avatar = await db("user_avatars").where({ user_id: user.id }).first("revision");
	return { ...user, avatarUrl: avatarUrl(user.id, avatar?.revision) };
}

export async function saveAvatar(trx, userId, avatar) {
	const { png, ...metadata } = avatar;
	const [row] = await trx("user_avatars")
		.insert({ user_id: userId, ...metadata })
		.onConflict("user_id")
		.merge({
			...metadata,
			revision: trx.raw("user_avatars.revision + 1"),
			updated_at: trx.fn.now(),
		})
		.returning("revision");
	await storeImage(trx, userId, png);
	return avatarUrl(userId, row.revision);
}
