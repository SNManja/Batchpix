import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { AvatarEditor } from "../src/avatar/AvatarEditor";
import { Portrait } from "../src/avatar/Portrait";
import { validAvatar, type Avatar } from "../src/avatar/model";

const key = "batchpix.avatar.demo.v1";
function load(): Avatar {
	try {
		const value = JSON.parse(localStorage.getItem(key) ?? "null");
		if (validAvatar(value)) return value;
	} catch {
		/* Storage may be disabled. */
	}
	return { hair: 6, dye: 1, skin: 1, mouth: 0, eyes: 0, extra: 3, bg: 0, shirt: 0 };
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
			<h1>Create your character</h1>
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
