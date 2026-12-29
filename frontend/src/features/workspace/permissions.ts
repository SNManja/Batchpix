export async function requestAccess(handle: FileSystemHandle, mode: "read" | "readwrite") {
	const access = handle as FileSystemHandle & {
		queryPermission?(options: { mode: string }): Promise<PermissionState>;
		requestPermission?(options: { mode: string }): Promise<PermissionState>;
	};
	if (!access.requestPermission || await access.queryPermission?.({ mode }) === "granted") return;
	if (await access.requestPermission({ mode }) !== "granted")
		throw new Error("Access denied. Reconnect or choose a different source.");
}
