import { parsePpm } from "../ppmDecoder";
import JSZip from "jszip";
import { getOutputFormats, imageExtensions, isPpm } from "../imageFormats";
import guessMimeType from "../components/Images/guessMimeType";
import type { ImageItem, PreviewSource } from "../types";
import type { EngineModule } from "../wasm";

const ORIGINAL_BASE = "/pics"; // ajustar según convención del proyecto
const PROCESSED_BASE = "/output"; // ajustar según convención del proyecto

// Añadir firma mínima del FS usada en este archivo
type FSLike = {
	mkdir?: (path: string) => void;
	readdir: (p: string) => string[];
	readFile: (p: string) => Uint8Array | ArrayBuffer;
	analyzePath?: (p: string) => { exists: boolean };
	stat: (p: string) => { size: number; mode: number };
	isDir: (mode: number) => boolean;
	unlink?: (p: string) => void;
	writeFile?: (p: string, data: Uint8Array | ArrayBuffer) => void;
};

export type OutputOptions = {
	output_suffix?: unknown;
	output_extension?: unknown;
};

export class MemfsAccessor {
	private engine: EngineModule;

	constructor(engine: EngineModule) {
		this.engine = engine;

		// Try to ensure /output exists if FS is already available.
		try {
			const maybeFS = this.engine.FS;
			if (maybeFS && typeof maybeFS.readdir === "function") {
				try {
					this.ensureDirExists(PROCESSED_BASE);
					console.debug(
						"MemfsAccessor: ensured output dir at constructor:",
						PROCESSED_BASE,
					);
				} catch (err) {
					console.warn(
						"MemfsAccessor: could not ensure output dir at constructor:",
						err,
					);
				}
			} else {
				// FS not ready yet; caller can call ensureOutputExists() later.
				console.debug(
					"MemfsAccessor: FS not ready in constructor, delayed ensure of",
					PROCESSED_BASE,
				);
			}
		} catch {
			/* ignore */
		}
	}

	async uploadFiles(files: FileList | File[]) {
		const FS = this.getFS();
		if (!FS.writeFile) throw new Error("MEMFS write unavailable");
		this.ensureDirExists(ORIGINAL_BASE);

		// Incluir tanto las imágenes ya cargadas como las de esta selección.
		const names = new Set(FS.readdir(ORIGINAL_BASE));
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

			const path = `${ORIGINAL_BASE}/${name}`;
			const bytes = new Uint8Array(await file.arrayBuffer());
			if (isPpm(name)) {
				try {
					parsePpm(bytes);
				} catch (error) {
					invalidPpm.push(file.name);
					console.warn("Invalid PPM:", file.name, error);
					continue;
				}
			}
			FS.writeFile(path, bytes);
			names.add(name);
			items.push(this.getImageItem(name, file));
		}
		return { items, duplicates, unsupported, invalidPpm };
	}

	// Devuelve el FS tipado o lanza si no está disponible
	private getFS(): FSLike {
		if (
			!this.engine ||
			!this.engine.FS ||
			typeof (this.engine.FS as unknown as FSLike).readFile !== "function"
		) {
			throw new Error("MEMFS not available on engine");
		}
		return this.engine.FS as unknown as FSLike;
	}

	// Ensure a directory exists in MEMFS, creating parent segments as needed.
	private ensureDirExists(dirPath: string): void {
		const FS = this.getFS();
		const mkdir = FS.mkdir?.bind(FS);
		if (typeof mkdir !== "function") {
			throw new Error("Emscripten FS.mkdir not available");
		}

		let normalized = dirPath === "/" ? "/" : dirPath.replace(/\/+$/, "");
		if (normalized === "") normalized = "/";

		try {
			if (FS.analyzePath?.(normalized)?.exists) {
				console.debug("ensureDirExists: already exists:", normalized);
				return;
			}
		} catch {
			// fallback to attempting creation below
		}

		const parts = normalized.split("/").filter(Boolean);
		let accum = dirPath.startsWith("/") ? "/" : "";
		for (let i = 0; i < parts.length; i++) {
			accum = accum === "/" ? `/${parts[i]}` : `${accum}/${parts[i]}`;
			try {
				if (FS.analyzePath?.(accum)?.exists) {
					console.debug("ensureDirExists: segment exists:", accum);
					continue;
				}
				console.debug("ensureDirExists: creating segment:", accum);
				mkdir(accum);
			} catch (err) {
				// ignore EEXIST-like errors; log unexpected ones
				console.debug(
					"ensureDirExists: mkdir ignored/failed for",
					accum,
					err,
				);
			}
		}
	}

	// Public helper to force creation of the output dir (useful if FS was not ready at ctor time)
	public ensureOutputExists(): void {
		try {
			this.ensureDirExists(PROCESSED_BASE);
		} catch (err) {
			console.warn("ensureOutputExists failed:", err);
			throw err;
		}
	}

	// Devuelve listado de paths completos en `dir` filtrado por las extensiones permitidas
	async listImagesInDir(dir: string): Promise<string[]> {
		const FS = this.getFS();
		// ensure directory exists so readdir won't fail unexpectedly
		try {
			this.ensureDirExists(dir);
		} catch {
			// if ensure fails, still attempt to list (and propagate below)
		}

		const entries: string[] = FS.readdir(dir);
		const files = entries
			.filter((name) => name !== "." && name !== "..")
			.map((name) => `${dir.replace(/\/$/, "")}/${name}`)
			.filter((p) => {
				const lower = p.toLowerCase();
				return imageExtensions.some((ext) => lower.endsWith(ext));
			});
		return files;
	}

	// A source retains only a name and path until the viewer requests its bytes.
	private previewSource(path: string): PreviewSource {
		const name = path.slice(path.lastIndexOf("/") + 1);
		return {
			name,
			getFile: async () => {
				const bytes = this.getFS().readFile(path);
				// File requires an unshared buffer, even with threaded WASM.
				const data = bytes instanceof Uint8Array ? new Uint8Array(bytes) : bytes;
				return new File([data], name, { type: guessMimeType(name) });
			},
		};
	}

	private clearDirectory(dir: string): void {
		const FS = this.getFS();
		if (!FS.unlink || !FS.analyzePath) {
			throw new Error("MEMFS cleanup unavailable");
		}
		if (!FS.analyzePath(dir).exists) return;

		for (const entry of FS.readdir(dir)) {
			if (entry === "." || entry === "..") continue;
			const path = `${dir}/${entry}`;
			if (FS.isDir(FS.stat(path).mode)) {
				this.clearDirectory(path);
			} else {
				FS.unlink(path);
			}
		}
	}

	clearInputFiles(): void {
		this.clearDirectory(ORIGINAL_BASE);
	}

	clearOutputFiles(): void {
		this.clearDirectory(PROCESSED_BASE);
	}

	deleteImage(image: ImageItem, remaining: ImageItem[]): void {
		const FS = this.getFS();
		if (!FS.unlink || !FS.analyzePath) {
			throw new Error("MEMFS cleanup unavailable");
		}

		const name = image.processedName;
		const paths: string[] = [];
		if (name && !remaining.some(item => item.processedName === name)) {
			if (name.includes("/")) throw new Error("Invalid output name");
			paths.push(PROCESSED_BASE + "/" + name);

			// C++ includes the extension in histogram names, but omits it for JSON.
			const statsDir = PROCESSED_BASE + "/stats";
			const stem = (path: string) => path.slice(0, path.lastIndexOf("."));
			const sharedStats = remaining.some(({ processedName }) =>
				processedName && stem(processedName) === stem(name),
			);
			if (!sharedStats) paths.push(`${statsDir}/${stem(name)}_stats.json`);

			if (FS.analyzePath(statsDir).exists) {
				for (const entry of FS.readdir(statsDir)) {
					const separator = entry.lastIndexOf("_");
					if (separator > 0 && entry.endsWith(".png") && entry.slice(0, separator) === name) {
						paths.push(statsDir + "/" + entry);
					}
				}
			}
		}

		// Keep the input available for retry if output cleanup fails.
		paths.push(ORIGINAL_BASE + "/" + image.name);
		for (const path of paths) {
			if (FS.analyzePath(path).exists) FS.unlink(path);
		}
	}

	exists(path: string): boolean {
		// puedes seguir usando ensureFS() si querés exigir FS; aquí usamos existencia no estricta
		if (!this.engine || !this.engine.FS) return false;
		const FS = this.engine.FS as FSLike;
		const res = !!FS.analyzePath?.(path)?.exists;
		if (!res) console.log("Path wasnt found:", path);
		return res;
	}

	processedNameFor(name: string, options: OutputOptions = {}): string {
		const dot = name.lastIndexOf(".");
		const base = dot >= 0 ? name.slice(0, dot) : name;
		const { output_suffix, output_extension } = options;
		const suffix = typeof output_suffix === "string" ? output_suffix : "";

		// Igual que processSingleImage: "auto" y valores desconocidos conservan el formato.
		const originalExt = dot >= 0 ? name.slice(dot) : "";
		const ext =
			typeof output_extension === "string" &&
			getOutputFormats(this.engine).includes(output_extension)
				? "." + output_extension
				: originalExt;

		return `${base}${suffix}${ext}`;
	}

	private getImageItem(name: string, original: PreviewSource): ImageItem {
		return { id: name, name, original, processedName: null, processed: null };
	}

	// Imprime en consola de forma "pretty" el árbol de ficheros a partir de `root`
	// Ejemplo de uso: memfs.printTree('/'); o memfs.printTree('/pics');
	printTree(root: string = "/"): void {
		// ensure root exists so traversal is meaningful (no-op if already present)
		try {
			this.ensureDirExists(root);
		} catch {
			/* ignore ensure errors for printTree */
		}

		const FS = this.getFS();

		const traverse = (dir: string, prefix: string) => {
			let entries: string[];
			try {
				entries = FS.readdir(dir)
					.filter((e) => e !== "." && e !== "..")
					.sort();
			} catch {
				console.warn(`Cannot read directory: ${dir}`);
				return;
			}

			entries.forEach((entry, idx) => {
				const isLast = idx === entries.length - 1;
				const full = `${dir.replace(/\/$/, "")}/${entry}`;
				let isDirectory = false;
				try {
					FS.readdir(full);
					isDirectory = true;
				} catch {
					isDirectory = false;
				}

				let sizeInfo = "";
				if (!isDirectory && typeof FS.stat === "function") {
					try {
						const st = FS.stat(full);
						if (st && typeof st.size === "number") {
							sizeInfo = ` (${st.size} bytes)`;
						}
					} catch {
						// ignore stat errors
					}
				}

				const line = `${prefix}${isLast ? "└─ " : "├─ "}${entry}${isDirectory ? "/" : ""}${sizeInfo}`;
				console.log(line);

				if (isDirectory)
					traverse(full, prefix + (isLast ? "   " : "│  "));
			});
		};

		console.log(root.replace(/\/$/, "") || "/");
		traverse(root === "/" ? "/" : root.replace(/\/$/, ""), "");
	}

	refreshImageItems(items: ImageItem[]): ImageItem[] {
		return items.map(item => {
			const path = item.processedName && PROCESSED_BASE + "/" + item.processedName;
			const processed = path && this.exists(path)
				? this.previewSource(path)
				: null;
			return { ...item, processed };
		});
	}

	async buildImageItemsFromOriginals(
		dir: string = ORIGINAL_BASE,
	): Promise<ImageItem[]> {
		let paths: string[];
		try {
			paths = await this.listImagesInDir(dir);
		} catch (err: unknown) {
			console.warn(`Failed to list images in ${dir}:`, err);
			return [];
		}

		return paths.map(path => {
			const original = this.previewSource(path);
			return this.getImageItem(original.name, original);
		});
	}

	// Crea un ZIP con todo el árbol bajo PROCESSED_BASE y fuerza la descarga en el navegador.
	// Resuelve cuando se ha intentado la descarga, rechaza en caso de error.
	async zipOutputFolder(filename = "output.zip"): Promise<void> {
		const FS = this.getFS();
		const root = PROCESSED_BASE.replace(/\/$/, "") || "/output";

		// make sure output folder exists so we can read it (creates parents)
		try {
			this.ensureDirExists(root);
		} catch (err) {
			// if we cannot ensure dir, surface meaningful error
			throw new Error(
				`Failed to ensure output directory exists: ${String(err)}`,
			);
		}

		const zip = new JSZip();

		const addDir = (dir: string, basePath = "") => {
			let entries: string[];
			try {
				entries = FS.readdir(dir).filter(
					(e) => e !== "." && e !== "..",
				);
			} catch (err) {
				// directorio no legible -> ignorar
				console.warn("Cannot read directory while zipping:", dir, err);
				return;
			}

			for (const entry of entries) {
				const full = `${dir.replace(/\/$/, "")}/${entry}`;
				const rel = basePath ? `${basePath}/${entry}` : entry;
				// detectar si es directorio intentando leerlo
				let isDir = false;
				try {
					FS.readdir(full);
					isDir = true;
				} catch {
					isDir = false;
				}

				if (isDir) {
					addDir(full, rel);
				} else {
					try {
						const data = FS.readFile(full);
						const uint8 =
							data instanceof Uint8Array
								? data
								: new Uint8Array(data);
						zip.file(rel, uint8);
					} catch (err) {
						console.warn(
							"Failed to read file for zipping:",
							full,
							err,
						);
					}
				}
			}
		};

		try {
			addDir(root, "");
			if (!Object.keys(zip.files).length) throw new Error("Process images before downloading.");
			const blob = await zip.generateAsync({
				type: "blob",
				compression: "DEFLATE",
				compressionOptions: { level: 9 },
			});

			const url = URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = filename;
			document.body.appendChild(a);
			a.click();
			a.remove();
			// liberar URL después de un tick para evitar problemas en algunos navegadores
			setTimeout(() => {
				try {
					URL.revokeObjectURL(url);
				} catch {
					/* ignore */
				}
			}, 1000);
		} catch (err) {
			console.error("zipOutputFolder failed:", err);
			throw err;
		}
	}

	// alias si prefieres otro nombre
	zipOutFolder(filename = "output.zip"): Promise<void> {
		return this.zipOutputFolder(filename);
	}
}
