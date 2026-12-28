import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Resvg } from "@resvg/resvg-js";
import { decodeAvatar, encodeAvatar, Portrait } from "../../build/creatures.js";

function renderCreature(input) {
	const value = decodeAvatar(input);
	if (!value) return null;

	// Only local drawing instructions and validated RGB values reach the renderer.
	const svg = renderToStaticMarkup(createElement(Portrait, { value, size: 128 }));
	const png = new Resvg(svg, { font: { loadSystemFonts: false } }).render().asPng();
	return { ...encodeAvatar(value), png };
}

const providers = new Map([["pixel-creatures", renderCreature]]);

export function prepareAvatar(input) {
	return providers.get(input?.provider)?.(input) ?? null;
}
