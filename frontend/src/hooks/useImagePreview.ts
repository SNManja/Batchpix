import type { EngineModule } from "../wasm";
import { createContext, useContext, useEffect, useState } from "react";
import { formatForPath } from "../imageFormats";
import { parsePpm, ppmPreview } from "../ppmDecoder";
import type { PreviewSource } from "../types";

export const PreviewEngine = createContext<EngineModule | null>(null);

function enginePreview(engine: EngineModule, bytes: Uint8Array): Promise<Blob> {
	const decoded = engine.decodePreview(bytes);
	if (!decoded) throw new Error("Cannot decode image");
	const { width, height, rgba } = decoded;
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas unavailable");
	ctx.putImageData(new ImageData(rgba, width, height), 0, 0);
	return new Promise((resolve, reject) => {
		canvas.toBlob(blob => {
			canvas.width = canvas.height = 0;
			if (blob) resolve(blob);
			else reject(new Error("Cannot encode preview"));
		}, "image/png");
	});
}

type Preview = { source: PreviewSource; url: string | null };

export function useImagePreview(source?: PreviewSource | null) {
	const engine = useContext(PreviewEngine);
	const [preview, setPreview] = useState<Preview | null>(null);

	useEffect(() => {
		if (!source) return;
		let cancelled = false;
		let url: string | undefined;

		async function load(input: PreviewSource) {
			const file = input instanceof File ? input : await input.getFile();
			if (cancelled) return;
			let blob: Blob = file;
			const mode = formatForPath(file.name)?.preview;
			if (mode === "wasm") {
				if (!engine) throw new Error("Preview engine unavailable");
				const bytes = await file.arrayBuffer();
				if (cancelled) return;
				blob = await enginePreview(engine, new Uint8Array(bytes));
			} else if (mode === "ppm") {
				const bytes = await file.arrayBuffer();
				if (cancelled) return;
				blob = await ppmPreview(parsePpm(new Uint8Array(bytes)));
			}
			if (cancelled) return;
			url = URL.createObjectURL(blob);
			setPreview({ source: input, url });
		}

		void load(source).catch(error => {
			if (cancelled) return;
			console.warn("Preview unavailable", source.name, error);
			setPreview({ source, url: null });
		});

		return () => {
			cancelled = true;
			if (url) URL.revokeObjectURL(url);
		};
	}, [source, engine]);

	// Never show the previous selection while a new file is loading.
	const current = preview?.source === source;
	return { url: current ? preview?.url ?? null : null, loading: !!source && !current };
}
