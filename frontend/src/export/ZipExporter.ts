import { formatForPath } from "../imageFormats";
import { ZipWriter } from "@zip.js/zip.js";
import type { Exporter } from "./Exporter";

type SavePicker = (options: {
	suggestedName: string;
	types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<FileSystemFileHandle>;

export const zipExporter: Exporter = {
	async export(entries, { suggestedName, signal, onProgress, onPhase }) {
		const browser = window as Window & { showSaveFilePicker?: SavePicker };
		if (!browser.showSaveFilePicker) {
			throw new Error("Saving ZIP files requires a browser with a file save picker. Your results are still available in this tab.");
		}
		signal.throwIfAborted();
		let destination;
		try {
			destination = await browser.showSaveFilePicker({
				suggestedName: suggestedName + ".zip",
				types: [{ description: "ZIP archive", accept: { "application/zip": [".zip"] } }],
			});
		} catch (error) {
			if (error instanceof DOMException && error.name === "AbortError") return null;
			throw error;
		}

		signal.throwIfAborted();
		onPhase?.("writing");
		const output = await destination.createWritable();
		try {
			// Commit only after the central directory has been written successfully.
			const zip = new ZipWriter(output, { preventClose: true, bufferedWrite: false });
			let completed = 0;
			for (const [path, handle] of entries) {
				signal.throwIfAborted();
				const file = await handle.getFile();
				signal.throwIfAborted();
				await zip.add(path, file.stream(), {
					level: formatForPath(path)?.compression.some(mode => mode === "lossy" || mode === "lossless") ? 0 : 6,
					signal,
				});
				onProgress(++completed);
			}
			signal.throwIfAborted();
			await zip.close();
			signal.throwIfAborted();
			await output.close();
			return { name: destination.name };
		} catch (error) {
			await output.abort().catch(() => {});
			throw error;
		}
	},
};
