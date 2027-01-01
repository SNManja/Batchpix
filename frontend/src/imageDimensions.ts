import type { Rule } from "./filterRegistry";
import { createContext } from "react";
import type { EngineModule } from "./wasm";

export type Dimensions = { width: number; height: number };
export const ReportOriginalSize = createContext<(size: Dimensions) => void>(() => {});
export const LengthContext = createContext<{ size?: Dimensions; engine: EngineModule } | null>(null);

type LengthValue = { value: number; unit: string };

export function readLength(value: unknown, rule: Rule): LengthValue | null {
	const raw = typeof value === "number" ? { value, unit: "px" } : value;
	if (!raw || typeof raw !== "object" || !("unit" in raw) || !("value" in raw) ||
		typeof raw.unit !== "string" || !rule.units?.includes(raw.unit) || typeof raw.value !== "number" ||
		!Number.isFinite(raw.value) || Object.keys(raw).length !== 2 || rule.min == null || rule.max == null) return null;
	const n = raw.value;
	if (raw.unit === "px") {
		if (n < rule.min || n > rule.max || (!rule.continuous && !Number.isInteger(n)) ||
			(rule.oddOnly && n % 2 === 0)) return null;
	} else if (rule.min >= 0 && n <= 0) return null;
	return { unit: raw.unit, value: n };
}

// Match LengthRestriction so downstream controls see the same stride as the engine.
export function resolvePixels(px: number, rule: Rule) {
	const snapped = rule.continuous ? px : rule.oddOnly ? 2 * Math.floor(px / 2) + 1 : Math.round(px);
	const effective = Math.min(rule.max ?? Infinity, Math.max(rule.min ?? -Infinity, snapped));
	return { effective, limited: snapped !== effective };
}
