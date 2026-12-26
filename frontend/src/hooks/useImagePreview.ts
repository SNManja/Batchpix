import { useEffect, useState } from "react";
import { isPpm } from "../imageFormats";
import { parsePpm, ppmPreview } from "../ppmDecoder";
import type { PreviewSource } from "../types";

type Preview = { source: PreviewSource; url: string | null };

export function useImagePreview(source?: PreviewSource | null) {
	const [preview, setPreview] = useState<Preview | null>(null);

	useEffect(() => {
		if (!source) return;
		let cancelled = false;
		let url: string | undefined;

		async function load(input: PreviewSource) {
			const file = input instanceof File ? input : await input.getFile();
			if (cancelled) return;
			let blob: Blob = file;
			if (isPpm(file.name)) {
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
	}, [source]);

	// Never show the previous selection while a new file is loading.
	const current = preview?.source === source;
	return { url: current ? preview?.url ?? null : null, loading: !!source && !current };
}
