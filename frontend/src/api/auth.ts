export function startGoogleLogin() {
	window.location.href = "/api/auth/google/start";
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
