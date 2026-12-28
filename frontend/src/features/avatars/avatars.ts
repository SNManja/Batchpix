import { lazy } from "react";

export type AvatarConfig = { provider: string; version: number; config: Record<string, string> };
export const OnboardingAvatar = lazy(() =>
	import("./CreatureProfile").then((m) => ({ default: m.OnboardingAvatar })),
);
export const ProfileEditor = lazy(() =>
	import("./CreatureProfile").then((m) => ({ default: m.ProfileEditor })),
);

export async function loadAvatar(signal: AbortSignal): Promise<AvatarConfig | null> {
	const res = await fetch("/api/me/avatar", { signal });
	if (!res.ok) throw new Error("Could not load your avatar.");
	return (await res.json()).avatar;
}

export async function saveAvatar(avatar: AvatarConfig): Promise<string> {
	const res = await fetch("/api/me/avatar", {
		method: "PUT",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(avatar),
	});
	if (!res.ok) throw new Error("Could not save your avatar.");
	return (await res.json()).avatarUrl;
}
