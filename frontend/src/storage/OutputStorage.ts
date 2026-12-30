import { createWorkspace, type Workspace } from "./workspace";

export type OutputFile = { name: string; stats: boolean; bytes: Uint8Array<ArrayBuffer> };

export class OutputStorage {
	private readonly workspace: Workspace;
	private readonly files = new Map<string, FileSystemFileHandle>();

	private constructor(workspace: Workspace) {
		this.workspace = workspace;
	}

	static async create() {
		return new OutputStorage(await createWorkspace());
	}

	async save(outputs: Iterable<OutputFile>) {
		let statistics: FileSystemFileHandle | undefined;
		for (const output of outputs) {
			const handle = await this.write(output);
			if (output.stats && output.name.endsWith("_stats.json")) statistics = handle;
		}
		return statistics;
	}

	private async write({ name, stats, bytes }: OutputFile) {
		const root = this.workspace.directory;
		const dir = stats ? await root.getDirectoryHandle("stats", { create: true }) : root;
		const handle = await dir.getFileHandle(name, { create: true });
		const stream = await handle.createWritable();
		try {
			await stream.write(bytes);
			await stream.close();
		} catch (error) {
			await stream.abort().catch(() => {});
			throw error;
		}
		this.files.set(stats ? "stats/" + name : name, handle);
		return handle;
	}

	image(name: string) {
		const handle = this.files.get(name);
		if (!handle) throw new Error("Missing output: " + name);
		return handle;
	}

	async removeImage(name: string, remaining: (string | null)[]) {
		if (remaining.includes(name)) return;
		const root = this.workspace.directory;
		for (const [path, file] of this.files) {
			if (!path.startsWith("stats/")) continue;
			const histogram = file.name.endsWith(".png") && file.name.slice(0, file.name.lastIndexOf("_")) === name;
			const json = file.name === name + "_stats.json";
			if (!histogram && !json) continue;
			const stats = await root.getDirectoryHandle("stats");
			await stats.removeEntry(file.name);
			this.files.delete(path);
		}
		await root.removeEntry(name);
		this.files.delete(name);
	}

	async dispose() {
		await this.workspace.dispose();
		this.files.clear();
	}

	entries(): IterableIterator<[string, FileSystemFileHandle]> {
		return this.files.entries();
	}

	get size() {
		return this.files.size;
	}
}
