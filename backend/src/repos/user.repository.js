export async function findUserIDViaEmail(db, email) {
	email = email.trim().toLowerCase();
	const row = await db("users").select("id").whereRaw("lower(email) = ?", [email]).first();
	return row ? row.id : null;
}
export async function createUser(db, email) {
	email = email.trim().toLowerCase();
	const [row] = await db("users").insert({ email }).returning(["id"]);
	return row ? row.id : null;
}

export async function findUserByID(db, id) {
	const row = await db("users").where({ id }).first();
	return row ? row : null;
}

export function findProfile(db, id) {
	return db("users")
		.leftJoin("user_avatars", "users.id", "user_avatars.user_id")
		.where("users.id", id)
		.first("users.id", "email", "username", "users.created_at", "username_available_at", "revision");
}

export function lockUser(trx, id) {
	return trx("users").where({ id }).forUpdate().first("username", "username_available_at");
}

export async function databaseTime(trx) {
	const [row] = await trx.select(trx.raw("clock_timestamp() as now"));
	return row.now;
}

export async function setUsername(trx, id, username, cooldownHours) {
	try {
		await trx("users")
			.where({ id })
			.update({
				username,
				username_available_at: trx.raw("clock_timestamp() + ? * interval '1 hour'", [cooldownHours]),
			});
	} catch (err) {
		if (
			err.code === "23505" &&
			["users_username_key", "users_username_lower_unique"].includes(err.constraint)
		) {
			throw new Error("USERNAME_TAKEN");
		}
		throw err;
	}
}
