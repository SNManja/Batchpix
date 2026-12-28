import "./avatar.css";

export function Avatar({ src, size = 28 }: { src?: string | null; size?: number }) {
	return src ? <img className="profile-avatar" src={src} width={size} height={size} alt="" /> : null;
}
