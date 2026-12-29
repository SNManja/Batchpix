import type { AvatarConfig } from "../features/avatars/avatars";
import type { User } from "../types";
export async function fetchMe() {
	const res = await fetch("/api/me", {
		method: "GET",
		credentials: "include",
	});

	if (!res.ok) {
		throw new Error(`GET /api/me failed: ${res.status}`);
	}

	return res.json();
}

export function completeOnboarding(username: string, avatar: AvatarConfig) {
	return saveProfile("/api/me/onboarding", "POST", { username, avatar });
}

export function updateUsername(username: string) {
	return saveProfile("/api/me/updateUsername", "PATCH", { username });
}

async function saveProfile(
	url: string,
	method: "POST" | "PATCH",
	body: { username: string; avatar?: AvatarConfig },
) {
	const res = await fetch(url, {
		method,
		credentials: "include",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
	const data = await res.json();
	if (res.ok) return data.user as User;
	if (data.error === "USERNAME_TAKEN") throw new Error("That username is already taken.");
	if (data.error === "USERNAME_COOLDOWN") {
		throw new Error("You can change your username on " + new Date(data.availableAt).toLocaleString());
	}
	if (data.error === "ONBOARDING_COMPLETED")
		throw new Error("Your profile is already set up. Reload to continue.");
	throw new Error("Could not save your profile. Please try again.");
}
