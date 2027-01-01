import type { Filter } from "../../filterRegistry";

export type ActiveModal =
	| { type: "help"; onAdd: (filter: Filter) => boolean; filters: Filter[] | null }
	| { type: "clear-images" }
	| { type: "presets" }
	| { type: "publish" }
	| null;
