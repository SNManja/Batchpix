import { useState } from "react";
import { catalog, randomAvatar, type Avatar, type Part } from "./model";
import { Portrait } from "./Portrait";
import "./editor.css";

const labels = {
	hair: "Hair",
	eyes: "Eyes",
	mouth: "Mouth",
	extra: "Extras",
	skin: "Skin",
	dye: "Hair color",
	shirt: "Shirt",
	bg: "Backdrop",
};
const groups = {
	Hair: ["hair", "dye"],
	Face: ["eyes", "mouth", "skin"],
	Extras: ["extra"],
	Style: ["shirt", "bg"],
} satisfies Record<string, Part[]>;
type Group = keyof typeof groups;

export function AvatarEditor({ initial, onSave }: { initial: Avatar; onSave: (v: Avatar) => void }) {
	const [group, setGroup] = useState<Group>("Hair");
	const [history, setHistory] = useState([initial]);
	const [index, setIndex] = useState(0);
	const v = history[index];
	function change(next: Avatar) {
		const list = [...history.slice(0, index + 1), next].slice(-100);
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
					<button disabled={!index} aria-label="Undo" onClick={() => setIndex(index - 1)}>
						↶
					</button>
					<button onClick={() => change(randomAvatar())}>⚄ Shuffle</button>
					<button
						disabled={index === history.length - 1}
						aria-label="Redo"
						onClick={() => setIndex(index + 1)}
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
				{groups[group].map((part: Part) => (
					<fieldset key={part}>
						<legend>{labels[part]}</legend>
						<div className={catalog[part][0].startsWith("#") ? "swatches" : "variants"}>
							{catalog[part].map((item, i) => {
								const next = { ...v, [part]: i };
								const preview = part === "eyes" || part === "hair" ? { ...next, extra: 0 } : next;
								const name = item.startsWith("#") ? labels[part] + " " + (i + 1) : item;
								return (
									<button
										key={item}
										title={name}
										aria-label={name}
										aria-pressed={v[part] === i}
										onClick={() => {
											if (i !== v[part]) change(next);
										}}
									>
										{item.startsWith("#") ? (
											<span style={{ background: item }} />
										) : (
											<Portrait value={preview} />
										)}
									</button>
								);
							})}
						</div>
					</fieldset>
				))}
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
