import { ownsWorkspace } from "./WorkspaceCoordinator";
import type { Workspace } from "./types";
import { migrateWorkspace, restoreWorkspace } from "./WorkspaceService";

const store = "settings";
let database: IDBDatabase | undefined;

export async function loadWorkspace(strict = false): Promise<Workspace> {
	try {
		database?.close();
		database = undefined;
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open("batchpix-workspace", 2);
			request.onupgradeneeded = () => {
				if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store);
			};
			request.onerror = () => reject(request.error);
			request.onblocked = () => reject(new Error("Workspace database blocked"));
			request.onsuccess = () => resolve(request.result);
		});
		db.onversionchange = () => db.close();
		const tx = db.transaction(store, "readwrite");
		const settings = tx.objectStore(store);
		const active = settings.get("active");
		let migrated: Workspace | undefined;
		active.onsuccess = () => {
			if (active.result !== undefined) return;
			const editor = settings.get("editor");
			const mode = settings.get("mode");
			const selection = settings.get("selection");
			selection.onsuccess = () => {
				migrated = migrateWorkspace(editor.result, mode.result, selection.result);
				settings.put(migrated, "active");
				for (const key of ["editor", "mode", "selection"]) settings.delete(key);
			};
		};
		await completed(tx);
		const workspace = migrated ?? restoreWorkspace(active.result);
		database = db;
		return workspace;
	} catch (error) {
		if (strict) throw error;
		console.warn("Workspace restore unavailable", error);
		return migrateWorkspace(null, null, null);
	}
}

function completed(tx: IDBTransaction) {
	return new Promise<void>((resolve, reject) => {
		tx.oncomplete = () => resolve();
		tx.onabort = () => reject(tx.error);
	});
}

// Read and patch inside one transaction so editor and source updates cannot clobber each other.
export async function saveSetting<K extends "editor" | "source">(key: K, value: Workspace[K]) {
	if (!ownsWorkspace()) return;
	if (!database) throw new Error("Workspace database unavailable");
	const tx = database.transaction(store, "readwrite");
	const settings = tx.objectStore(store);
	const request = settings.get("active");
	request.onsuccess = () => {
		const record: Workspace = request.result;
		if (record?.version !== 1) return tx.abort();
		try {
			settings.put({ ...record, [key]: value, updatedAt: Date.now() }, "active");
		} catch {
			tx.abort();
		}
	};
	await completed(tx);
}

export async function replaceWorkspace(editor: Workspace["editor"], source: Workspace["source"]) {
	if (!database) throw new Error("Workspace database unavailable");
	const tx = database.transaction(store, "readwrite");
	tx.objectStore(store).put({ version: 1, updatedAt: Date.now(), editor, source }, "active");
	await completed(tx);
}
