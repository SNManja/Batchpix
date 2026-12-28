import type { Parameter } from "../../../../filterRegistry";

export const hexPattern = /^#[0-9a-f]{6}$/i;

export function isColor(param: Parameter, value: unknown): value is number[] {
	const { elementType, elementRestriction, length } = param.restriction;
	return param.uiHint === "color" && param.type === "array" && elementType === "float" &&
		length === 3 && elementRestriction?.min === 0 && elementRestriction.max === 1 &&
		Array.isArray(value) && value.length === 3 &&
		value.every(v => Number.isFinite(v) && v >= 0 && v <= 1);
}

// Match kLinearGamma in core/pixel.hpp. Only quantize for the display.
const gamma = 2.2;
export function toHex(rgb: number[]) {
	return "#" + rgb.map(v => Math.round(255 * v ** (1 / gamma)).toString(16).padStart(2, "0")).join("");
}

export function fromHex(hex: string) {
	return [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** gamma);
}
