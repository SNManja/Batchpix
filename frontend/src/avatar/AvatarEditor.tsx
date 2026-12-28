import { useEffect, useRef, useState } from "react";
import {
	catalog,
	colors,
	colorValue,
	type ColorPart,
	randomAvatar,
	type Avatar,
	type Part,
} from "./model";
import { Portrait } from "./Portrait";
import "./editor.css";

const labels = {
	species: "Choose a creature",
	eyes: "Eyes",
	mouth: "Mouth",
	extra: "Accessories",
	body: "Body",
	accent: "Details",
	pattern: "Markings",
	bg: "Solid color",
};
const groups = {
	Creature: ["species", "body"],
	Face: ["eyes", "mouth"],
	Extras: ["extra"],
	Style: ["pattern", "accent"],
	Scene: ["bg"],
} satisfies Record<string, Part[]>;
type Group = keyof typeof groups;

const recentKey = "batchpix.avatar.recentColors";
function loadRecent(): string[] {
	try {
		const saved: unknown = JSON.parse(localStorage.getItem(recentKey) ?? "[]");
		if (Array.isArray(saved))
			return saved.filter((c) => typeof c === "string" && /^#[a-f0-9]{6}$/i.test(c)).slice(0, 8);
	} catch {
		/* Storage may be disabled. */
	}
	return [];
}

function ColorInput({
	label,
	color,
	onChange,
	onEnd,
}: {
	label: string;
	color: string;
	onChange: (value: string) => void;
	onEnd: () => void;
}) {
	const channels = ["R", "G", "B"];
	const rgb = channels.map((_, i) => parseInt(color.slice(1 + i * 2, 3 + i * 2), 16));
	return (
		<div className="rgb-input">
			<label className="spectrum">
				<input
					type="color"
					aria-label={label + " spectrum"}
					value={color}
					onBlur={onEnd}
					onChange={(e) => onChange(e.target.value)}
				/>
				{color.toUpperCase()}
			</label>
			{channels.map((channel, i) => (
				<label key={channel}>
					{channel}
					<input
						type="number"
						min={0}
						max={255}
						inputMode="numeric"
						aria-label={label + " " + channel}
						value={rgb[i]}
						onFocus={(e) => e.target.select()}
						onBlur={onEnd}
						onChange={(e) => {
							const value = Math.round(Number(e.target.value));
							rgb[i] = Math.max(0, Math.min(255, value));
							onChange("#" + rgb.map((n) => n.toString(16).padStart(2, "0")).join(""));
						}}
					/>
				</label>
			))}
		</div>
	);
}

export function AvatarEditor({ initial, onSave }: { initial: Avatar; onSave: (v: Avatar) => void }) {
	const [group, setGroup] = useState<Group>("Creature");
	const [history, setHistory] = useState([initial]);
	const [index, setIndex] = useState(0);
	const v = history[index];
	const [recent, setRecent] = useState(loadRecent);
	const beforeEdit = useRef(recent);
	useEffect(() => {
		try {
			localStorage.setItem(recentKey, JSON.stringify(recent));
		} catch {
			/* Keep the palette available in memory. */
		}
	}, [recent]);
	// Coalesce live updates from one color edit into a single undo step.
	const editing = useRef<Part | null>(null);
	function change(next: Avatar, part: Part | null = null) {
		const replace = part !== null && editing.current === part;
		if (part && typeof next[part] === "string") {
			// Keep only the final shade from a continuous color picker gesture.
			if (!replace) beforeEdit.current = recent;
			const color = next[part].toLowerCase();
			setRecent([color, ...beforeEdit.current.filter((c) => c !== color)].slice(0, 8));
		}
		editing.current = part;
		const list = [...history.slice(0, replace ? index : index + 1), next].slice(-100);
		setHistory(list);
		setIndex(list.length - 1);
	}
	return (
		<section className="avatar-editor">
			<div className="portrait-pane">
				<div className="portrait-main">
					<Portrait value={v} />
				</div>
				<div className="portrait-actions">
					<button
						disabled={!index}
						aria-label="Undo"
						onClick={() => {
							editing.current = null;
							setIndex(index - 1);
						}}
					>
						↶
					</button>
					<button onClick={() => change(randomAvatar())}>⚄ Shuffle</button>
					<button
						disabled={index === history.length - 1}
						aria-label="Redo"
						onClick={() => {
							editing.current = null;
							setIndex(index + 1);
						}}
					>
						↷
					</button>
				</div>
			</div>
			<div className="portrait-settings">
				<nav aria-label="Avatar features">
					{(Object.keys(groups) as Group[]).map((g) => (
						<button key={g} aria-pressed={group === g} onClick={() => setGroup(g)}>
							{g}
						</button>
					))}
				</nav>
				{groups[group].flatMap((part: Part) => {
					const options = catalog[part].map((item, i) => ({ item, i }));
					const rows =
						part === "bg"
							? [
									{ label: "Scenes", items: options.slice(colors.bg.length) },
									{ label: labels.bg, items: options.slice(0, colors.bg.length) },
								]
							: [{ label: labels[part], items: options }];
					return rows.map(({ label, items }) => {
						const isPalette = items[0].item.startsWith("#");
						const selected = isPalette
							? colorValue(part as ColorPart, v[part])?.toLowerCase()
							: undefined;
						return (
							<fieldset key={label} data-part={part}>
								<legend>{label}</legend>
								<div className={isPalette ? "swatches" : "variants"}>
									{items.map(({ item, i }) => {
										const next = { ...v, [part]: i };

										const name = item.startsWith("#") ? labels[part] + " " + (i + 1) : item;
										return (
											<button
												key={item}
												title={name}
												aria-label={name}
												aria-pressed={isPalette ? selected === item : v[part] === i}
												onClick={() => {
													if (isPalette ? selected !== item : i !== v[part]) change(next);
												}}
											>
												{item.startsWith("#") ? (
													<span style={{ background: item }} />
												) : (
													<Portrait value={next} />
												)}
											</button>
										);
									})}
								</div>
								{isPalette && (
									<ColorInput
										label={label}
										color={selected ?? colors.bg[0]}
										onChange={(value) => change({ ...v, [part]: value }, part)}
										onEnd={() => {
											editing.current = null;
										}}
									/>
								)}
								{isPalette && recent.length > 0 && (
									<>
										<div className="recent-label">Recent colors</div>
										<div className="swatches">
											{recent.map((color) => (
												<button
													key={color}
													title={color}
													aria-label={"Recent " + color}
													aria-pressed={selected === color}
													onClick={() => {
														if (selected !== color) change({ ...v, [part]: color });
													}}
												>
													<span style={{ background: color }} />
												</button>
											))}
										</div>
									</>
								)}
							</fieldset>
						);
					});
				})}
				<footer>
					<span>
						<Portrait value={v} /> Profile preview
					</span>
					<button onClick={() => onSave(v)}>Save avatar</button>
				</footer>
			</div>
		</section>
	);
}
