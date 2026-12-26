const ROOT = "batchpix-sessions";
const PREFIX = "batch-";

export async function sessionRoot() {
	if (!navigator.storage?.getDirectory || !navigator.locks) {
		throw new Error("Private file storage is unavailable. Use a compatible browser on HTTPS or localhost.");
	}
	const root = await navigator.storage.getDirectory();
	return root.getDirectoryHandle(ROOT, { create: true });
}

async function remove(root: FileSystemDirectoryHandle, name: string) {
	try {
		await root.removeEntry(name, { recursive: true });
	} catch (error) {
		if (!(error instanceof DOMException && error.name === "NotFoundError")) throw error;
	}
}

// An active tab holds its batch lock until disposal. Closing the tab releases
// the lock even if the page never gets a chance to run asynchronous cleanup.
export async function cleanAbandonedSessions() {
	const root = await sessionRoot();
	for await (const [name, entry] of root) {
		if (entry.kind !== "directory" || !name.startsWith(PREFIX)) continue;
		await navigator.locks.request(ROOT + "/" + name, { ifAvailable: true }, async lock => {
			if (lock) await remove(root, name);
		});
	}
}

export type Workspace = {
	directory: FileSystemDirectoryHandle;
	dispose: () => Promise<void>;
};

export async function createWorkspace(): Promise<Workspace> {
	const root = await sessionRoot();
	const name = PREFIX + crypto.randomUUID();
	return new Promise<Workspace>((resolve, reject) => {
		void navigator.locks.request(ROOT + "/" + name, async () => {
			const directory = await root.getDirectoryHandle(name, { create: true });
			await new Promise<void>(release => resolve({
				directory,
				async dispose() {
					try {
						await remove(root, name);
					} finally {
						release();
					}
				},
			}));
		}).catch(reject);
	});
}
