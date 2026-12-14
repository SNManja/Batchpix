import type { ShowToast } from "../../../hooks/useToast";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	fetchCommunityPresets,
	fetchUserPresets,
	PresetSignInRequired,
	type PresetSort,
} from "../../../api/presets";
import { PresetCard } from "./PresetCard";
import { PresetMark } from "./PresetMark";
import "./PresetModal.css";

export type PresetListItem = {
	id: string;
	name: string;
	description: string;
	creator_id: string;
	created_at: string;
	votes: number;
	creator_name?: string | null;
};

function useDebounce<T>(
	value: T,
	delay: number,
	onDebounced?: (value: T) => void,
) {
	const [debounced, setDebounced] = useState(value);

	useEffect(() => {
		const id = setTimeout(() => {
			setDebounced(value);
			onDebounced?.(value);
		}, delay);

		return () => clearTimeout(id);
	}, [value, delay, onDebounced]);

	return debounced;
}

type PaginationInfo = {
	page: number;
	limit: number;
	total: number;
	totalPages: number;
	hasNext: boolean;
	hasPrev: boolean;
};

function fetchPresets(
	section: "mine" | "community",
	query: string,
	sort: PresetSort,
	page: number,
	signal?: AbortSignal,
) {
	if (section === "mine") {
		return fetchUserPresets(query, sort, page, signal);
	} else {
		return fetchCommunityPresets(query, sort, page, signal);
	}
}

export function PresetModal({
	open,
	onClose,
	showToast,
	onApply,
}: {
	open: boolean;
	onClose: () => void;
	showToast: ShowToast;
	onApply: (presetJson: string) => void;
}) {
	const [section, setSection] = useState<"mine" | "community">("community");
	const searchRef = useRef<HTMLInputElement>(null);
	const [retry, setRetry] = useState(0);
	const [inputValue, setInputValue] = useState("");
	const [sort, setSort] = useState<PresetSort>("newest");
	const [result, setResult] = useState<{
		key: string;
		items: PresetListItem[];
		pagination?: PaginationInfo;
		error?: "session" | "network";
	}>();
	const [page, setPage] = useState(1);

	const handleDebouncedQuery = useCallback(() => {
		setPage((prev) => (prev === 1 ? prev : 1));
	}, []);

	const debouncedQuery = useDebounce(inputValue, 400, handleDebouncedQuery);

	const key = JSON.stringify([section, debouncedQuery, sort, page, retry]);
	const current = result?.key === key ? result : undefined;
	const paginationInfo = current?.pagination;

	const goToFirstPage = () => setPage(1);

	const handleSectionChange = (nextSection: "mine" | "community") => {
		if (nextSection === section) return;
		setSection(nextSection);
		goToFirstPage();
	};

	const handleSortChange = (nextSort: PresetSort) => {
		if (nextSort === sort) return;
		setSort(nextSort);
		goToFirstPage();
	};

	useEffect(() => {
		const controller = new AbortController();

		async function loadPresets() {
			try {
				const { items, pagination } = await fetchPresets(
					section,
					debouncedQuery,
					sort,
					page,
					controller.signal,
				);
				if (!controller.signal.aborted) setResult({ key, items, pagination });
			} catch (err) {
				if (controller.signal.aborted) return;
				setResult({
					key,
					items: [],
					error: err instanceof PresetSignInRequired ? "session" : "network",
				});
			}
		}

		loadPresets();

		return () => {
			controller.abort();
		};
	}, [debouncedQuery, sort, section, page, key]);

	if (!open) return null;

	function emptyState() {
		if (!current) return <p role="status">Loading presets…</p>;

		if (current.error === "network") {
			return (
				<>
					<h3>Couldn’t load presets</h3>
					<p>Check your connection and try again.</p>
					<button className="btn btn-secondary" onClick={() => setRetry(retry + 1)}>
						Try again
					</button>
				</>
			);
		}

		if (!current.error && debouncedQuery.trim()) {
			return (
				<>
					<h3>No matching presets</h3>
					<p>Try another name or keyword.</p>
					<button className="btn btn-secondary" onClick={() => {
						setInputValue("");
						searchRef.current?.focus();
					}}>
						Clear search
					</button>
				</>
			);
		}

		if (section === "community") {
			return (
				<>
					<h3>No community presets yet</h3>
					<p>Publish a pipeline to share it with the community.</p>
				</>
			);
		}

		return (
			<>
				<h3>{current.error ? "Sign in to see your presets" : "No presets yet"}</h3>
				<p>{current.error ? "You can still explore community presets." : "Pipelines you publish will appear here."}</p>
				<button className="btn btn-secondary" onClick={() => {
					setInputValue("");
					handleSectionChange("community");
				}}>
					Browse community
				</button>
			</>
		);
	}

	return (
		<div
			className="preset-modal__overlay"
			role="dialog"
			aria-modal="true"
			aria-label="Presets"
			onClick={onClose}
		>
			<div className="preset-modal" onClick={(e) => e.stopPropagation()}>
				<header className="preset-modal__header">
					<h2 className="preset-modal__title">Presets</h2>

					<div className="preset-modal__header-actions">
						<button
							type="button"
							className={`preset-modal__tab ${section === "mine" ? "preset-modal__tab--active" : ""}`}
							onClick={() => handleSectionChange("mine")}
						>
							My presets
						</button>
						<button
							type="button"
							className={`preset-modal__tab ${section === "community" ? "preset-modal__tab--active" : ""}`}
							onClick={() => handleSectionChange("community")}
						>
							Community
						</button>

						<button
							type="button"
							className="preset-modal__close"
							onClick={onClose}
							aria-label="Close presets modal"
						>
							×
						</button>
					</div>
				</header>

				<div className="preset-modal__toolbar">
					<input
						ref={searchRef}
						type="text"
						className="preset-modal__search"
						placeholder="Search presets..."
						value={inputValue}
						onChange={(e) => setInputValue(e.target.value)}
					/>

					<select
						className="preset-modal__sort"
						value={sort}
						onChange={(e) =>
							handleSortChange(
								e.target.value as PresetSort,
							)
						}
					>
						<option value="newest">Newest</option>
						<option value="oldest">Oldest</option>
						<option value="az">A–Z</option>
					</select>
				</div>

				<section className="preset-modal__content">
					{current?.items.length ? (
						<div className="preset-modal__list">
							{current.items.map((preset) => (
								<PresetCard
									key={preset.id}
									preset={preset}
									onApply={onApply}
									showToast={showToast}
								/>
							))}
						</div>
					) : (
						<div className="preset-modal__empty" aria-live="polite">
							{current && (
								<div className="preset-modal__art" aria-hidden="true">
									<PresetMark id="10" />
									<PresetMark id="6" />
									<PresetMark id="9" />
								</div>
							)}
							{emptyState()}
						</div>
					)}
				</section>

				{paginationInfo && paginationInfo.total > 0 && (
					<footer className="preset-modal__footer">
						<button
							type="button"
							className="preset-modal__page-btn"
							disabled={!paginationInfo.hasPrev}
							onClick={() => setPage((prev) => prev - 1)}
						>
							Previous
						</button>

						<span className="preset-modal__page-info">
							Page {paginationInfo.page} of{" "}
							{paginationInfo.totalPages}
						</span>

						<button
							type="button"
							className="preset-modal__page-btn"
							disabled={!paginationInfo.hasNext}
							onClick={() => setPage((prev) => prev + 1)}
						>
							Next
						</button>
					</footer>
				)}
			</div>
		</div>
	);
}
