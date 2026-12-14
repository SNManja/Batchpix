export const isDemo = import.meta.env.MODE === "demo";

export const features = {
	authentication: !isDemo,
	remotePresets: !isDemo,
	publishing: !isDemo,
};
