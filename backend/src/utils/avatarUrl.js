export function avatarUrl(id, revision) {
	return revision ? `/api/avatars/${id}/${revision}.png` : null;
}
