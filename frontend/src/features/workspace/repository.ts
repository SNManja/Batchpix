export type EditorSettings = { text: string; advanced: boolean; live: boolean };
export type Workspace = {
	editor: EditorSettings;
	mode: "folder" | "upload";
	selection: string | null;
};

function defaults(): Workspace {
	let folder = false;
	try {
		folder = localStorage.getItem("batchpix-source") === "folder";
	} catch { /* Storage can be disabled. */ }
	return { editor: { text: "", advanced: false, live: false }, mode: folder ? "folder" : "upload", selection: null };
}

const store = "settings";
let database: IDBDatabase | undefined;

export async function loadWorkspace(): Promise<Workspace> {
	const initial = defaults();
	try {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open("batchpix-workspace", 1);
			request.onupgradeneeded = () => request.result.createObjectStore(store);
			request.onerror = () => reject(request.error);
			request.onblocked = () => reject(new Error("Workspace database blocked"));
			request.onsuccess = () => resolve(request.result);
		});
		db.onversionchange = () => db.close();
		const tx = db.transaction(store);
		const settings = tx.objectStore(store);
		const editor = settings.get("editor");
		const mode = settings.get("mode");
		const selection = settings.get("selection");
		await completed(tx);
		database = db;
		const value = editor.result;
		if (typeof value?.text === "string" && typeof value.live === "boolean" && typeof value.advanced === "boolean")
			initial.editor = value;
		if (mode.result === "upload" || mode.result === "folder") initial.mode = mode.result;
		if (typeof selection.result === "string") initial.selection = selection.result;
	} catch (error) {
		console.warn("Workspace restore unavailable", error);
	}
	return initial;
}

function completed(tx: IDBTransaction) {
	return new Promise<void>((resolve, reject) => {
		tx.oncomplete = () => resolve();
		tx.onabort = () => reject(tx.error);
	});
}

// Independent keys keep a selection change from overwriting an editor draft in another tab.
export async function saveSetting<K extends keyof Workspace>(key: K, value: Workspace[K]) {
	if (!database) throw new Error("Workspace database unavailable");
	const tx = database.transaction(store, "readwrite");
	tx.objectStore(store).put(value, key);
	await completed(tx);
}
