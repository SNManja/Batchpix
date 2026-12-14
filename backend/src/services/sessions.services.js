import {
	createSession,
	getValidSession,
	revokeSession,
} from "../repos/sessions.repository.js";

export async function createLoginSession(db, userId, request) {
	return await createSession(
		db,
		userId,
		request.ip ?? null,
		30,
		request.headers["user-agent"] ?? null,
	);
}

const sessionIdFormat = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function validateSessionId(db, sessionId) {
	if (!sessionIdFormat.test(sessionId)) return null;
	const session = await getValidSession(db, sessionId);
	return session ? session.user_id : null;
}

export async function logoutSession(db, sessionId) {
	if (sessionIdFormat.test(sessionId)) await revokeSession(db, sessionId);
}
