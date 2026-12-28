// Keep image bytes out of profile and preset list queries.
export async function storeImage(trx, userId, png) {
	await trx("avatar_images").insert({ user_id: userId, png }).onConflict("user_id").merge(["png"]);
}

export async function readImage(db, userId, revision) {
	const row = await db("avatar_images")
		.join("user_avatars", "avatar_images.user_id", "user_avatars.user_id")
		.where({ "avatar_images.user_id": userId, revision })
		.first("png");
	return row?.png;
}
