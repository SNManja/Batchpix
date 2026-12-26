import JSZip from "jszip";
import { createWorkspace, type Workspace } from "./workspace";

type OutputFile = { name: string; stats: boolean; bytes: Uint8Array<ArrayBuffer> };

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
		for (const output of outputs) await this.write(output);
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
	}

	image(name: string) {
		const handle = this.files.get(name);
		if (!handle) throw new Error("Missing output: " + name);
		return handle;
	}

	async removeImage(name: string, remaining: (string | null)[]) {
		if (remaining.includes(name)) return;
		const stem = (file: string) => file.slice(0, file.lastIndexOf("."));
		const shared = remaining.some(other => other && stem(other) === stem(name));
		const root = this.workspace.directory;
		for (const [path, file] of this.files) {
			if (!path.startsWith("stats/")) continue;
			const histogram = file.name.endsWith(".png") && file.name.slice(0, file.name.lastIndexOf("_")) === name;
			const json = !shared && file.name === stem(name) + "_stats.json";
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

	async download(filename: string) {
		const zip = new JSZip();
		for (const [path, handle] of this.files) {
			const file = await handle.getFile();
			zip.file(path, await file.arrayBuffer());
		}
		if (!this.files.size) throw new Error("Process images before downloading.");
		const blob = await zip.generateAsync({
			type: "blob", compression: "DEFLATE", compressionOptions: { level: 9 },
		});
		const url = URL.createObjectURL(blob);
		const link = document.createElement("a");
		link.href = url;
		link.download = filename;
		document.body.appendChild(link);
		link.click();
		link.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}
}
