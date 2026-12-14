import type { Filter } from "../../filterRegistry";

export type ActiveModal =
	| { type: "help"; filters: Filter[] | null }
	| { type: "clear-images" }
	| { type: "presets" }
	| { type: "publish" }
	| null;
