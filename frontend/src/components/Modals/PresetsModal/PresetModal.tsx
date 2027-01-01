import { features } from "../../../config";
import { FeatureButton } from "../../ui/FeatureButton";
import { readBuiltIns } from "../../../memfs/builtInPresets";
import type { EngineModule } from "../../../wasm";
import type { ShowToast } from "../../../hooks/useToast";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	deletePreset,
	fetchCommunityPresets,
	fetchUserPresets,
	PresetSignInRequired,
	LikeRateLimit,
	setPresetLike,
	type LikePeriod,
	type PresetSort,
} from "../../../api/presets";
import { DeletePresetDialog } from "./DeletePresetDialog";
import { PresetCard } from "./PresetCard";
import { PresetMark } from "./PresetMark";
import "./PresetModal.css";

const periodLabels: Record<LikePeriod, string> = {
	all: "All time",
	"24h": "Last 24 hours",
	"7d": "Last 7 days",
	"30d": "Last 30 days",
	year: "Last year",
};

type Section = "builtin" | "mine" | "community" | "liked";

export type PresetListItem = {
	id: string;
	name: string;
	description: string;
	votes?: number;
	period_votes?: number;
	liked?: boolean;
	liked_in_period?: boolean;
	localJson?: string;
	creator_avatar_url?: string | null;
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

export function PresetModal({
	signedIn,
	engine,
	open,
	onClose,
	showToast,
	onApply,
}: {
	signedIn: boolean;
	engine: EngineModule;
	open: boolean;
	onClose: () => void;
	showToast: ShowToast;
	onApply: (presetJson: string, name: string) => void;
}) {
	const [section, setSection] = useState<Section>("builtin");
	const searchRef = useRef<HTMLInputElement>(null);
	const [toDelete, setToDelete] = useState<PresetListItem | null>(null);
	const [deleting, setDeleting] = useState(false);
	const [revision, setRevision] = useState(0);
	const [inputValue, setInputValue] = useState("");
	const [sort, setSort] = useState<PresetSort>("newest");
	const [period, setPeriod] = useState<LikePeriod>("all");
	const [pendingLikes, setPendingLikes] = useState<string[]>([]);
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

	const key = JSON.stringify([section, debouncedQuery, sort, period, page]);
	const [builtIns] = useState(() => {
		try {
			return readBuiltIns(engine);
		} catch (error) {
			console.error(error);
			return null;
		}
	});
	const query = inputValue.trim().toLowerCase();
	const current: typeof result = section === "builtin"
		? { key, items: builtIns?.filter((item) =>
			(item.name + " " + item.description).toLowerCase().includes(query),
		) ?? [] }
		: result?.key === key ? result : undefined;
	const paginationInfo = current?.pagination;

	const goToFirstPage = () => setPage(1);

	const handleSectionChange = (nextSection: Section) => {
		if (nextSection === section) return;
		setInputValue("");
		setSection(nextSection);
		setSort(nextSection === "community" ? "popular" : "newest");
		setPeriod(nextSection === "community" ? "7d" : "all");
		goToFirstPage();
	};

	const handleSortChange = (nextSort: PresetSort) => {
		if (nextSort === sort) return;
		setSort(nextSort);
		goToFirstPage();
	};

	useEffect(() => {
		if (section === "builtin" || !features.remotePresets) return;
		const remoteSection = section;
		const controller = new AbortController();

		async function loadPresets() {
			try {
				const { items, pagination } = remoteSection === "mine"
					? await fetchUserPresets(debouncedQuery, sort, page, controller.signal)
					: await fetchCommunityPresets(debouncedQuery, sort, page, controller.signal, period, remoteSection === "liked");
				if (controller.signal.aborted) return;
				const lastPage = Math.max(1, pagination.totalPages);
				if (page > lastPage) {
					setPage(lastPage);
					return;
				}
				setResult({ key, items, pagination });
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
	}, [debouncedQuery, sort, period, section, page, key, revision]);

	async function toggleLike(preset: PresetListItem) {
		const { id, liked = false, votes = 0 } = preset;
		if (pendingLikes.includes(id)) return;
		const signIn = () => showToast({ type: "info", title: "Sign in to like presets", message: "Use your Google account to save your likes." });
		if (!signedIn) return signIn();
		function update(values: Pick<PresetListItem, "votes" | "liked" | "period_votes" | "liked_in_period">) {
			setResult(prev => prev?.key === key ? {
				...prev, items: prev.items.map(item => item.id === id ? { ...item, ...values } : item),
			} : prev);
		}
		setPendingLikes(prev => [...prev, id]);
		const recent = preset.period_votes ?? 0;
		const delta = liked ? (preset.liked_in_period ? -1 : 0) : 1;
		update({ liked: !liked, votes: votes + (liked ? -1 : 1), period_votes: recent + delta });
		try {
			update(await setPresetLike(id, !liked, period));
			// Keep Community in place until the next navigation. Liked loses a row.
			if (section === "liked") setRevision(v => v + 1);
		} catch (error) {
			update({ liked, votes, period_votes: recent });
			if (error instanceof LikeRateLimit) return showToast({ type: "warning", title: "Too many likes", message: "Wait a minute before trying again." });
			if (error instanceof PresetSignInRequired) signIn();
			else showToast({ type: "error", title: "Couldn’t update like", message: "Check your connection and try again." });
		} finally {
			setPendingLikes(prev => prev.filter(value => value !== id));
		}
	}

	async function confirmDelete() {
		if (!toDelete || deleting) return;
		setDeleting(true);
		try {
			await deletePreset(toDelete.id);
			setRevision((v) => v + 1);
			showToast({ type: "success", title: "Preset deleted", message: toDelete.name });
		} catch (error) {
			showToast({
				type: "error",
				title: "Couldn’t delete preset",
				message: error instanceof PresetSignInRequired
					? "Sign in again to delete this preset."
					: "Check your connection and try again.",
			});
		} finally {
			setDeleting(false);
			setToDelete(null);
		}
	}

	if (!open) return null;

	function emptyState() {
		if (!current) return <p role="status">Loading presets…</p>;

		if (current.error === "network") {
			return (
				<>
					<h3>Couldn’t load presets</h3>
					<p>Check your connection and try again.</p>
					<button className="btn btn-secondary" onClick={() => setRevision((v) => v + 1)}>
						Try again
					</button>
				</>
			);
		}

		if (section === "builtin" && !builtIns?.length) return <p>Built-in presets unavailable.</p>;

		if (!current.error && (section === "builtin" ? query : debouncedQuery.trim())) {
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

		if (section === "liked" && !current.error) {
			return <><h3>No liked presets yet</h3><p>Like a preset in Community to find it here.</p></>;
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
						{(["builtin", "community", "liked", "mine"] as const).filter(tab => tab !== "liked" || signedIn).map((tab) => (
							<FeatureButton
								key={tab}
								type="button"
								available={tab === "builtin" || features.remotePresets}
								explanation={tab === "mine"
									? "Your saved presets are available when you sign in to the full version of Batchpix."
									: "Community presets are available in the full version of Batchpix."}
								className={`preset-modal__tab ${section === tab ? "preset-modal__tab--active" : ""}`}
								aria-pressed={section === tab}
								onClick={() => handleSectionChange(tab)}
							>
								{tab === "builtin" ? "Built-in" : tab === "community" ? "Community" : tab === "liked" ? "Liked" : "My presets"}
							</FeatureButton>
						))}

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
						aria-label="Search presets"
						placeholder="Search presets..."
						value={inputValue}
						onChange={(e) => setInputValue(e.target.value)}
					/>

					{section !== "builtin" && section !== "liked" && <select
						className="preset-modal__sort"
						aria-label="Sort presets"
						value={sort}
						onChange={(e) =>
							handleSortChange(
								e.target.value as PresetSort,
							)
						}
					>
						<option value="newest">Newest</option>
						{section === "community" && <option value="popular">Most liked</option>}
						<option value="oldest">Oldest</option>
						<option value="az">A–Z</option>
					</select>}
					{sort === "popular" && <select className="preset-modal__sort" aria-label="Likes received"
						value={period} onChange={event => { setPeriod(event.target.value as LikePeriod); goToFirstPage(); }}>
						{Object.entries(periodLabels).map(([value, label]) => (
							<option key={value} value={value}>{label}</option>
						))}
					</select>}
				</div>

				<section className="preset-modal__content">
					{current?.items.length ? (
						<div className="preset-modal__list">
							{current.items.map((preset) => (
								<PresetCard
									key={preset.id}
									preset={preset}
									onLike={section === "builtin" ? undefined : toggleLike}
									liking={pendingLikes.includes(preset.id)}
									periodLabel={sort === "popular" && period !== "all" ? periodLabels[period].toLowerCase() : undefined}
									onApply={onApply}
									onDelete={section === "mine" ? setToDelete : undefined}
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
				{toDelete && (
					<DeletePresetDialog
						preset={toDelete}
						deleting={deleting}
						onCancel={() => setToDelete(null)}
						onConfirm={confirmDelete}
					/>
				)}
			</div>
		</div>
	);
}
