import type { EngineModule } from "./wasm";

export type Parameter = {
	name: string;
	description: string;
	type: string;
	defaultValue: string | number | boolean;
	restriction: {
		mode: "strict" | "flex" | "none";
		min?: number;
		max?: number;
		step?: number;
		oddOnly?: boolean;
		allowedValues?: string[];
	};
};

export type Filter = {
	name: string;
	category: string;
	description: string;
	params: Parameter[];
};

const cache = new WeakMap<EngineModule, Filter[]>();

export function getFilterRegistry(engine: EngineModule): Filter[] | null {
	const cached = cache.get(engine);
	if (cached) return cached;

	try {
		const raw = engine.ccall?.("get_filter_registry_json", "string", [], []);
		if (typeof raw !== "string") return null;
		const registry: Record<string, Omit<Filter, "name" | "params"> & {
			params: Record<string, Parameter>;
		}> = JSON.parse(raw);
		const filters = Object.entries(registry).map(([name, info]) => ({
			name,
			category: info.category,
			description: info.description,
			params: Object.values(info.params),
		}));
		if (!filters.length) return null;
		filters.sort((a, b) => a.name.localeCompare(b.name));
		cache.set(engine, filters);
		return filters;
	} catch (error) {
		console.error("Unable to read filter registry", error);
		return null;
	}
}

export function serializeFilterStep(filter: Filter) {
	const params = Object.fromEntries(filter.params.map(({ name, defaultValue }) => {
		// The registry encodes the RGB vector as text, but the pipeline expects an array.
		if (filter.name === "alphaBlending" && name === "alpha" && typeof defaultValue === "string") {
			return [name, JSON.parse(defaultValue)];
		}
		return [name, defaultValue];
	}));
	return JSON.stringify({ filter: filter.name, params }, null, 2);
}
