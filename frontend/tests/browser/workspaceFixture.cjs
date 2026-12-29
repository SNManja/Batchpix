module.exports = async function readWorkspace(page) {
	return page.evaluate(async () => {
		const db = await new Promise((resolve, reject) => {
			const open = indexedDB.open("batchpix-workspace");
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const tx = db.transaction("settings");
		const store = tx.objectStore("settings");
		const keys = store.getAllKeys();
		const record = store.get("active");
		await new Promise(resolve => { tx.oncomplete = resolve; });
		db.close();
		const { source } = record.result;
		if (source.mode === "folder") {
			source.input = source.input?.name ?? null;
			source.output = source.output?.name ?? null;
		}
		return { keys: keys.result, ...record.result };
	});
};
