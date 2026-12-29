import type { WorkspaceSource } from "../types";

// Strategies only map metadata. Reopening files requires a separate permission check.
export interface WorkspaceStrategy<T extends WorkspaceSource, Input> {
	clear(): T;
	save(input: Input): T;
	restore(record: T): T;
}
