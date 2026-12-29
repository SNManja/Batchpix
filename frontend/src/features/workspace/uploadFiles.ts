import { imageExtensions } from "../../imageFormats";

// Keep File snapshots usable by the existing preview and processing paths.
const handles = new WeakMap<File, FileSystemFileHandle>();

export function handleFor(file: File) {
	return handles.get(file) ?? null;
}

export async function openFile(handle: FileSystemFileHandle) {
	const file = await handle.getFile();
	handles.set(file, handle);
	return file;
}

type PickerWindow = Window & {
	showOpenFilePicker?(options: {
		multiple: boolean;
		types: { description: string; accept: Record<string, string[]> }[];
	}): Promise<FileSystemFileHandle[]>;
};

export async function pickUploads(): Promise<File[]> {
	const picker = (window as PickerWindow).showOpenFilePicker;
	if (!picker) throw new DOMException("Picker unavailable", "NotSupportedError");
	const selected = await picker.call(window, {
		multiple: true,
		types: [{ description: "Images", accept: { "image/*": imageExtensions } }],
	});
	return Promise.all(selected.map(openFile));
}

export function droppedUploads(data: DataTransfer): Promise<File[]> {
	// Both file and handle access must start before the drop event returns.
	const files = Array.from(data.files);
	const items = Array.from(data.items).filter(item => item.kind === "file");
	return Promise.all(files.map(async (file, i) => {
		const item = items[i] as DataTransferItem & { getAsFileSystemHandle?(): Promise<FileSystemHandle | null> };
		try {
			const handle = await item?.getAsFileSystemHandle?.();
			if (handle?.kind === "file" && handle.name === file.name)
				handles.set(file, handle as FileSystemFileHandle);
		} catch { /* The File is still usable for this session. */ }
		return file;
	}));
}
