export type EngineStatus = "idle" | "processing" | "error";

export type PreviewSource = File | {
	name: string;
	getFile(): Promise<File>;
};

export type ImageItem = {
	id: string;
	name: string;
	original: PreviewSource;
	processedName: string | null;
	processed: PreviewSource | null;
	statistics?: FileSystemFileHandle;
};

export type PipelineStep = {
	id: string;
	filter: string;
	params: Record<string, unknown>;
};

export type PipelineData = {
	steps: PipelineStep[];
};

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export type User = {
	id: string;
	email: string;
	username?: string | null;
	avatarUrl?: string | null;
	username_available_at?: string | null;
	created_at: string;
};
