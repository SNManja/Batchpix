import type { EngineModule } from "./wasm";

type Scalar = string | number | boolean;

type Value = Scalar | Value[] | { [field: string]: Value };

export type Rule = {
	type?: string;
	length?: number;
	minLength?: number;
	maxLength?: number;
	strictlyIncreasing?: boolean | string;
	elementType?: string;
	elementRestriction?: Rule;
	fields?: Record<string, Rule>;
	labels?: string[];
	mode: "strict" | "flex" | "none";
	min?: number;
	max?: number;
	step?: number;
	oddOnly?: boolean;
	allowedValues?: string[];
	units?: string[];
	continuous?: boolean;
	stride?: boolean;
};

export type Parameter = {
	uiHint?: "auto" | "color" | "seed" | "gradientSlider" | "point2D" | "gradientEditor" | "palette" | "collapsible" | "segmented" | "toggle";
	params?: Record<string, Parameter>;
	options?: { id: string; displayName: string; description: string; params: Record<string, Parameter> }[];
	flat?: boolean;
	gradient?: string[];
	pairWith?: string;
	name: string;
	description: string;
	type: string;
	defaultValue: Value;
	restriction: Rule;
};

export type Filter = {
	name: string;
	displayName: string;
	category: string;
	categoryOrder: number;
	description: string;
	params: Parameter[];
	sections?: { name: string; description: string; uiHint: Parameter["uiHint"]; fields: string[] }[];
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
			sections: info.sections,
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
		return [name, structuredClone(defaultValue)];
	}));
	return { filter: filter.name, params };
}


// Visual sections share rendering with groups while keeping the original step keys.
export function displayParams(filter: Filter): Parameter[] {
	if (!filter.sections?.length) return filter.params;
	const grouped = new Set(filter.sections.flatMap(section => section.fields));
	const fields = new Map(filter.params.map(param => [param.name, param]));
	return [
		...filter.params.filter(p => !grouped.has(p.name)),
		...filter.sections.map(section => ({
			...section, type: "group", flat: true, restriction: { mode: "none" as const },
			params: Object.fromEntries(section.fields.map(key => [key, fields.get(key)!])),
			defaultValue: Object.fromEntries(section.fields.map(key => [key, fields.get(key)!.defaultValue])),
		})),
	];
}
