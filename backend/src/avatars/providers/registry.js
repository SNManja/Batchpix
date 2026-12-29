import { renderCreature } from "./pixel-creatures.js";

const providers = new Map([["pixel-creatures", renderCreature]]);

export function prepareAvatar(input) {
	return providers.get(input?.provider)?.(input) ?? null;
}
