export type PresetSort = "newest" | "oldest" | "az" | "popular";
export type LikePeriod = "all" | "24h" | "7d" | "30d" | "year";

function parseParams(query: string, sort: PresetSort) {
	const params = new URLSearchParams();

	if (query.trim() !== "") {
		params.set("q", query.trim());
	}

	params.set("limit", "20");

	params.set("sort", sort === "popular" ? "votes" : sort === "az" ? "name" : "created_at");
	params.set("order", sort === "newest" || sort === "popular" ? "DESC" : "ASC");
	return params;
}

export class PresetSignInRequired extends Error {}

export async function fetchUserPresets(
	query: string,
	sort: PresetSort,
	page: number,
	signal?: AbortSignal,
) {
	const params = parseParams(query, sort);

	params.set("page", page.toString());

	const res = await fetch(`/api/userPresets?${params.toString()}`, {
		signal,
	});

	if (res.status === 401) throw new PresetSignInRequired();
	if (!res.ok) throw new Error("Failed to fetch personal presets");

	return res.json();
}

export async function fetchCommunityPresets(
	query: string,
	sort: PresetSort,
	page: number,
	signal?: AbortSignal,
	period: LikePeriod = "all",
	likedOnly = false,
) {
	const params = parseParams(query, sort);
	params.set("page", String(page));
	if (sort === "popular") params.set("period", period);
	const endpoint = likedOnly ? "likedPresets" : "communityPresets";
	const res = await fetch(`/api/${endpoint}?${params}`, { signal });
	if (res.status === 401) throw new PresetSignInRequired();
	if (!res.ok) throw new Error("Failed to fetch presets");
	return res.json();
}

export class LikeRateLimit extends Error {}

export async function setPresetLike(id: string, liked: boolean, period: LikePeriod): Promise<{
	liked: boolean; votes: number; period_votes: number; liked_in_period: boolean;
}> {
	const res = await fetch(`/api/presets/${encodeURIComponent(id)}/like?period=${period}`, {
		method: liked ? "PUT" : "DELETE",
	});
	if (res.status === 401) throw new PresetSignInRequired();
	if (res.status === 429) throw new LikeRateLimit();
	if (!res.ok) throw new Error("Failed to update like");
	return res.json();
}

export async function fetchPresetPipeline(pipelineId: string) {
	const res = await fetch(`/api/pipeline/${pipelineId}`);
	if (!res.ok) {
		throw new Error("Failed to fetch preset pipeline");
	}
	return res.json();
}

export type PublishPresetPayload = {
	name: string;
	description: string;
	pipeline: string | unknown[];
};

export type PublishedPresetResponse = {
	id: string;
	name: string;
	description: string | null;
	pipeline?: unknown[];
	creator_id?: string;
	creator_avatar_url?: string | null;
	creator_name?: string | null;
	created_at?: string;
	votes?: number;
};

export async function publishPreset(
	payload: PublishPresetPayload,
	signal?: AbortSignal,
): Promise<PublishedPresetResponse> {
	const normalizedPayload = {
		...payload,
		pipeline:
			typeof payload.pipeline === "string"
				? payload.pipeline
				: JSON.stringify(payload.pipeline, null, 2),
	};

	const response = await fetch("/api/publishPreset", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
		},
		credentials: "include",
		signal,
		body: JSON.stringify(normalizedPayload),
	});

	const rawBody = await response.text();

	let parsedBody: unknown = null;
	try {
		parsedBody = rawBody ? JSON.parse(rawBody) : null;
	} catch {
		parsedBody = null;
	}

	if (!response.ok) {
		let message = `HTTP ${response.status} ${response.statusText}`;

		if (
			parsedBody &&
			typeof parsedBody === "object" &&
			parsedBody !== null &&
			("error" in parsedBody || "message" in parsedBody)
		) {
			const body = parsedBody as { error?: string; message?: string };
			message = body.error || body.message || message;
		} else if (rawBody.trim()) {
			message = `${message}\n${rawBody}`;
		}

		console.error("publishPreset failed", {
			status: response.status,
			statusText: response.statusText,
			requestPayload: normalizedPayload,
			rawBody,
			parsedBody,
		});

		throw new Error(message);
	}

	if (parsedBody === null) {
		throw new Error("Server returned an empty or invalid JSON response");
	}

	return parsedBody as PublishedPresetResponse;
}

export async function deletePreset(id: string): Promise<void> {
	const response = await fetch(`/api/presets/${encodeURIComponent(id)}`, {
		method: "DELETE",
		credentials: "include",
	});
	if (response.status === 401) throw new PresetSignInRequired();
	if (response.status !== 204) throw new Error("Failed to delete preset");
}
