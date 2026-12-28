import type { AvatarConfig } from "../features/avatars/avatars";
import type { User } from "../types";
/*
Backend api list
	- "/api/auth/:provider/start"
	- "/api/auth/:provider/callback"
	- "/api/auth/logout"
	- "/api/me"
	- "/api/me/updateUsername"
*/

export function startGoogleLogin() {
	window.location.href = "/api/auth/google/start";
}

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

export async function updateUsername(username: string, avatar?: AvatarConfig) {
	const res = await fetch("/api/me/updateUsername", {
		method: "PATCH",
		credentials: "include",
		headers: {
			"Content-Type": "application/json",
		},
		body: JSON.stringify({ username, avatar }),
	});

	const data = await res.json();
	if (res.ok) return data.user as User;
	if (data.error === "USERNAME_TAKEN") throw new Error("That username is already taken.");
	if (data.error === "USERNAME_COOLDOWN") {
		throw new Error("You can change your username on " + new Date(data.availableAt).toLocaleString());
	}
	throw new Error("Could not save username. Please try again.");
}

export async function logout() {
	const res = await fetch("/api/auth/logout", {
		method: "POST",
		credentials: "include",
	});

	if (!res.ok && res.status !== 204) {
		throw new Error(`Logout failed: ${res.status}`);
	}
}
