import type { EngineModule } from "../wasm";

export function readBuiltIns(engine: EngineModule) {
	const fs = engine.FS;
	if (!fs?.readdir || !fs.readFile) throw new Error("Preset storage unavailable");
	const decoder = new TextDecoder();
	const presets = [];
	for (const file of fs.readdir("/presets").filter((name) => name.endsWith(".json"))) {
		const source = decoder.decode(fs.readFile("/presets/" + file));
		const preset = JSON.parse(source);
		if (typeof preset.name !== "string" || !Array.isArray(preset.pipeline)) {
			throw new Error("Invalid preset: " + file);
		}
		presets.push({
			id: file,
			name: preset.name as string,
			description: typeof preset.description === "string" ? preset.description : "",
			creator_name: "Batchpix",
			localJson: JSON.stringify(preset, null, 2),
		});
	}
	return presets.sort((a, b) => a.name.localeCompare(b.name));
}
