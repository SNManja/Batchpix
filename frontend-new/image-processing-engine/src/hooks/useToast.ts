import { useRef, useState } from "react";

export type ToastMessage = {
	type: "warning" | "error" | "success" | "info";
	title: string;
	message: string;
};

export function useToast() {
	const nextId = useRef(0);
	const [queue, setQueue] = useState<(ToastMessage & { id: number })[]>([]);

	function showToast(message: ToastMessage) {
		const toast = { ...message, id: nextId.current++ };
		setQueue((current) => [...current, toast]);
	}

	function dismiss(id: number) {
		setQueue((current) => current.filter((toast) => toast.id !== id));
	}

	return { showToast, dismiss, toasts: queue.slice(0, 3) };
}
