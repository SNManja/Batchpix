import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { AvatarEditor } from "../src/avatar/AvatarEditor";
import { Portrait } from "../src/avatar/Portrait";
import { colors, validAvatar, type Avatar } from "../src/avatar/model";

const key = "batchpix.avatar.demo.v3";
const oldColors = {
	body: [
		"#59dabe",
		"#ff866b",
		"#af8afa",
		"#ffd260",
		"#69bafa",
		"#ff92bc",
		"#eff1db",
		"#8d9aaf",
		"#a86846",
		"#d89d64",
		"#83c64d",
		"#fb913a",
	],
	accent: ["#fff3ce", "#ffae74", "#f287ba", "#adffba", "#bceafa", "#f7de60", "#debbff", "#fe664d"],
	bg: ["#93c4fb", "#ffbc8c", "#baa4ed", "#90e2be", "#ffadc3", "#ffdc7c", "#cbdce9", "#565585"],
};

function loadPrevious(): unknown {
	const saved = JSON.parse(localStorage.getItem("batchpix.avatar.demo.v2") ?? "null");
	if (!saved || typeof saved !== "object") return null;
	for (const part of ["body", "accent", "bg"] as const) {
		const index = saved[part];
		if (typeof index !== "number") continue;
		saved[part] =
			part === "bg" && index >= oldColors.bg.length
				? index - oldColors.bg.length + colors.bg.length
				: oldColors[part][index];
	}
	return saved;
}

function load(): Avatar {
	try {
		const value = JSON.parse(localStorage.getItem(key) ?? "null") ?? loadPrevious();
		if (validAvatar(value)) return value;
	} catch {
		/* Storage may be disabled. */
	}
	return { species: 0, body: 4, accent: 2, eyes: 0, mouth: 0, extra: 0, bg: "#565585", pattern: 1 };
}
export function Demo() {
	const [avatar, setAvatar] = useState(load);
	const [message, setMessage] = useState("Try a new look. Saved avatars stay in this browser.");
	function save(v: Avatar) {
		try {
			localStorage.setItem(key, JSON.stringify(v));
			setAvatar(v);
			setMessage("Saved in this browser. Your Batchpix account is unchanged.");
		} catch {
			setMessage("Browser storage is unavailable.");
		}
	}
	return (
		<>
			<header>
				Batchpix <small>PLAYGROUND</small>
				<Portrait value={avatar} />
			</header>
			<h1>Create your creature</h1>
			<AvatarEditor initial={avatar} onSave={save} />
			<p role="status">{message}</p>
		</>
	);
}
createRoot(document.querySelector("main")!).render(
	<React.StrictMode>
		<Demo />
	</React.StrictMode>,
);
