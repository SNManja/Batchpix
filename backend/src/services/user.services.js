import { prepareAvatar } from "../avatars/providers/registry.js";
import { databaseTime, findProfile, lockUser, setUsername } from "../repos/user.repository.js";
import { avatarUrl } from "../utils/avatarUrl.js";
import { persistAvatar } from "./avatar.services.js";

const COOLDOWN_HOURS = 30 * 24;

function normalizeUsername(value) {
	const name = typeof value === "string" ? value.trim().toLowerCase() : "";
	return /^[a-z0-9_]{3,30}$/.test(name) ? name : null;
}

export async function getProfile(db, id) {
	const row = await findProfile(db, id);
	if (!row) return null;
	const { revision, ...user } = row;
	return { ...user, avatarUrl: avatarUrl(id, revision) };
}

export async function completeOnboarding(db, id, value, config) {
	const username = normalizeUsername(value);
	if (!username) return { error: "INVALID_USERNAME" };
	if (!config) return { error: "AVATAR_REQUIRED" };
	const avatar = prepareAvatar(config);
	if (!avatar) return { error: "INVALID_AVATAR" };

	return db.transaction(async (trx) => {
		const user = await lockUser(trx, id);
		if (!user) return null;
		if (user.username) return { error: "ONBOARDING_COMPLETED" };

		await setUsername(trx, id, username, COOLDOWN_HOURS);
		await persistAvatar(trx, id, avatar);
		return { user: await getProfile(trx, id) };
	});
}

export async function changeUsername(db, id, value) {
	const username = normalizeUsername(value);
	if (!username) return { error: "INVALID_USERNAME" };

	return db.transaction(async (trx) => {
		// Recheck the deadline after acquiring the row lock, even if another tab just renamed.
		const user = await lockUser(trx, id);
		if (!user) return null;
		if (!user.username) return { error: "ONBOARDING_REQUIRED" };
		if (user.username === username) return { user: await getProfile(trx, id) };

		const availableAt = user.username_available_at;
		if (availableAt && availableAt > (await databaseTime(trx))) {
			return { error: "USERNAME_COOLDOWN", availableAt };
		}
		await setUsername(trx, id, username, COOLDOWN_HOURS);
		return { user: await getProfile(trx, id) };
	});
}
