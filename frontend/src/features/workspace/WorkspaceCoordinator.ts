import { useSyncExternalStore } from "react";

const lockName = "batchpix-workspace-autosave";
const listeners = new Set<() => void>();
const pending = new Set<() => void>();
let release: (() => void) | undefined;
let owner = false;
let channel: BroadcastChannel | undefined;

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => { listeners.delete(listener); };
}

export function useWorkspaceOwnership() {
	return useSyncExternalStore(subscribe, ownsWorkspace);
}

export function ownsWorkspace() {
	return owner;
}

export function onHandoff(flush: () => void) {
	pending.add(flush);
	return () => { pending.delete(flush); };
}

export function activate() {
	if (!release) throw new Error("Autosave lock lost");
	owner = true;
	listeners.forEach(listener => listener());
}

export function relinquish() {
	if (owner) pending.forEach(flush => flush());
	owner = false;
	listeners.forEach(listener => listener());
	release?.();
	release = undefined;
}

function acquire(transfer: boolean) {
	return new Promise<boolean>((resolve, reject) => {
		const options = transfer ? { signal: AbortSignal.timeout(4000) } : { ifAvailable: true };
		void navigator.locks.request(lockName, options, lock => {
			if (!lock) {
				resolve(false);
				return;
			}
			return new Promise<void>(unlock => {
				release = unlock;
				resolve(true);
			});
		}).catch(reject);
		if (transfer) channel?.postMessage("release");
	});
}

export async function startOwnership() {
	if (typeof BroadcastChannel !== "undefined") {
		channel = new BroadcastChannel(lockName);
		channel.onmessage = event => {
			if (event.data === "release" && owner) relinquish();
		};
	}
	window.addEventListener("pagehide", relinquish);
	if (await acquire(false)) activate();
	return owner;
}

// Serialize simultaneous takeovers. Never steal a lock from an unresponsive tab.
export async function takeOwnership(prepare: () => Promise<void>) {
	await navigator.locks.request(lockName + "-transfer", { ifAvailable: true }, async lock => {
		if (!lock) throw new Error("Transfer in progress");
		if (!await acquire(false)) await acquire(true);
		try {
			await prepare();
			activate();
		} catch (error) {
			relinquish();
			throw error;
		}
	});
}
