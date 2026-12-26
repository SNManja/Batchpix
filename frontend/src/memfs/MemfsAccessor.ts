import { parsePpm } from "../ppmDecoder";
import { imageExtensions, isPpm } from "../imageFormats";
import guessMimeType from "../components/Images/guessMimeType";
import type { ImageItem, PreviewSource } from "../types";
import type { EngineModule } from "../wasm";

type FSLike = {
	mkdir(path: string): void;
	readdir(path: string): string[];
	readFile(path: string): Uint8Array;
	analyzePath(path: string): { exists: boolean };
	stat(path: string): { mode: number };
	isDir(mode: number): boolean;
	unlink(path: string): void;
	writeFile(path: string, data: Uint8Array): void;
};

export class MemfsAccessor {
	private readonly fs: FSLike;

	constructor(engine: EngineModule) {
		this.fs = engine.FS as FSLike;
	}

	async uploadFiles(files: FileList | File[], existing: ImageItem[]) {
		const names = new Set(existing.map(image => image.name));
		const items: ImageItem[] = [];
		const duplicates: string[] = [];
		const unsupported: string[] = [];
		const invalidPpm: string[] = [];

		for (const file of Array.from(files)) {
			const dot = file.name.lastIndexOf(".");
			const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : "";
			if (!imageExtensions.includes(ext)) {
				unsupported.push(file.name);
				continue;
			}

			const name = file.name.slice(0, dot) + ext;
			if (names.has(name)) {
				duplicates.push(file.name);
				continue;
			}

			if (isPpm(name)) {
				try {
					parsePpm(new Uint8Array(await file.arrayBuffer()));
				} catch (error) {
					invalidPpm.push(file.name);
					console.warn("Invalid PPM:", file.name, error);
					continue;
				}
			}
			names.add(name);
			items.push(this.getImageItem(name, file));
		}
		return { items, duplicates, unsupported, invalidPpm };
	}

	async loadInput({ name, original }: ImageItem) {
		for (const dir of ["/pics", "/output"]) {
			if (!this.fs.analyzePath(dir).exists) this.fs.mkdir(dir);
		}
		const file = original instanceof File ? original : await original.getFile();
		this.fs.writeFile("/pics/" + name, new Uint8Array(await file.arrayBuffer()));
	}

	private *files(dir: string) {
		if (!this.fs.analyzePath(dir).exists) return;
		for (const name of this.fs.readdir(dir)) {
			if (name === "." || name === "..") continue;
			const path = dir + "/" + name;
			if (!this.fs.isDir(this.fs.stat(path).mode)) yield { name, path };
		}
	}

	clearTemporaryFiles() {
		for (const dir of ["/pics", "/output", "/output/stats"]) {
			for (const { path } of this.files(dir)) this.fs.unlink(path);
		}
	}

	*outputs() {
		for (const dir of ["/output", "/output/stats"]) {
			for (const { name, path } of this.files(dir)) {
				const bytes = this.fs.readFile(path);
				yield { name, stats: dir === "/output/stats", bytes: new Uint8Array(bytes) };
			}
		}
	}

	private getImageItem(name: string, original: PreviewSource): ImageItem {
		return { id: name, name, original, processedName: null, processed: null };
	}

	examples(): ImageItem[] {
		return Array.from(this.files("/examples"), ({ name, path }) =>
			this.getImageItem(name, {
				name,
				getFile: async () => new File([new Uint8Array(this.fs.readFile(path))], name, {
					type: guessMimeType(name),
				}),
			}),
		);
	}
}
