import type { EngineModule } from "./wasm";

type Scalar = string | number | boolean;

type ScalarRule = {
	mode: "strict" | "flex" | "none";
	min?: number;
	max?: number;
	step?: number;
	oddOnly?: boolean;
	allowedValues?: string[];
};

export type Parameter = {
	uiHint?: "auto" | "color" | "seed" | "gradientSlider" | "point2D";
	gradient?: string[];
	pairWith?: string;
	name: string;
	description: string;
	type: string;
	defaultValue: Scalar | Scalar[];
	restriction: ScalarRule & {
		length?: number;
		elementType?: string;
		elementRestriction?: ScalarRule;
		labels?: string[];
	};
};

export type Filter = {
	name: string;
	displayName: string;
	category: string;
	categoryOrder: number;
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
			displayName: info.displayName ?? name,
			category: info.category,
			categoryOrder: info.categoryOrder ?? 0,
			description: info.description,
			params: Object.values(info.params),
		}));
		if (!filters.length) return null;
		filters.sort((a, b) => a.displayName.localeCompare(b.displayName));
		cache.set(engine, filters);
		return filters;
	} catch (error) {
		console.error("Unable to read filter registry", error);
		return null;
	}
}

export function getFilterCategories(filters: Filter[]) {
	const order = new Map(filters.map(filter => [filter.category, filter.categoryOrder]));
	return [...order.keys()].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0) || a.localeCompare(b));
}

export function createFilterStep(filter: Filter) {
	const params = Object.fromEntries(filter.params.map(({ name, defaultValue }) => {
		return [name, Array.isArray(defaultValue) ? [...defaultValue] : defaultValue];
	}));
	return { filter: filter.name, params };
}
