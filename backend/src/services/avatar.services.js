import { prepareAvatar } from "../avatars/providers/registry.js";
import { readImage, storeImage } from "../avatars/storage/postgres-storage.js";
import { findAvatar, upsertAvatar } from "../repos/avatar.repository.js";
import { lockUser } from "../repos/user.repository.js";
import { avatarUrl } from "../utils/avatarUrl.js";

export async function getAvatar(db, userId) {
	return (await findAvatar(db, userId)) ?? null;
}

export function getAvatarImage(db, userId, revision) {
	return readImage(db, userId, revision);
}

// Onboarding supplies its own transaction so the name, configuration and PNG commit together.
export async function persistAvatar(trx, userId, prepared) {
	const { png, ...metadata } = prepared;
	const revision = await upsertAvatar(trx, userId, metadata);
	await storeImage(trx, userId, png);
	return avatarUrl(userId, revision);
}

export async function updateAvatar(db, userId, input) {
	const avatar = prepareAvatar(input);
	if (!avatar) return { error: "INVALID_AVATAR" };

	return db.transaction(async (trx) => {
		const user = await lockUser(trx, userId);
		if (!user) return null;
		if (!user.username) return { error: "ONBOARDING_REQUIRED" };
		return { avatarUrl: await persistAvatar(trx, userId, avatar) };
	});
}
