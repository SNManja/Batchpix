export type OutputEntry = readonly [path: string, file: FileSystemFileHandle];

export interface ExportOptions {
	suggestedName: string;
	signal: AbortSignal;
	onProgress: (completed: number) => void;
	onPhase: (phase: ExportPhase, total?: number) => void;
}

export interface Exporter {
	export(entries: Iterable<OutputEntry>, options: ExportOptions): Promise<{ name: string } | null>;
}

export type ExportMethod = "zip" | "folder";
export type ExportPhase = "selecting" | "checking" | "reviewing" | "writing";
