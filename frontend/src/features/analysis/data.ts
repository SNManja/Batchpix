import schema from "../../../../engine/schemas/analysis.schema.json";

export const channels = schema.properties.histograms.properties;
export type Channel = keyof typeof channels;
export const names = Object.keys(channels) as Channel[];
export const rgb: Channel[] = ["redChannel", "greenChannel", "blueChannel"];

export const labels = {
	mean: ["Mean", "Average intensity, from 0 to 255."],
	median: ["Median", "Half the pixels fall on either side of this value."],
	stdDeviation: ["Std. deviation", "How widely intensities spread around the mean."],
	min: ["Minimum", "Lowest pixel value."],
	max: ["Maximum", "Highest pixel value."],
	entropy: ["Entropy", "Diversity of intensities, in bits."],
	mode: ["Mode", "Most common intensity."],
	range: ["Range", "Maximum minus minimum."],
	variance: ["Variance", "Average squared distance from the mean."],
	iqr: ["Middle 50% range", "Distance between the 25th and 75th percentiles."],
	skewness: ["Skewness", "Positive when the distribution tails toward brighter values."],
	kurtosis: ["Excess kurtosis", "Weight of the tails relative to a normal distribution."],
};

type Summary = Record<keyof typeof labels, number | null> & { percentiles: Record<string, number> };
export type Data = {
	histograms: Partial<Record<Channel, number[]>>;
	metrics: Partial<Record<Channel, Summary>>;
};

export async function readAnalysis(source: FileSystemFileHandle): Promise<Data> {
	const file = await source.getFile();
	// Local files can be replaced outside Batchpix after processing.
	if (file.size > 1024 * 1024) throw new Error("Unexpected statistics size");
	const raw = JSON.parse(await file.text());
	const data: Data = { histograms: {}, metrics: {} };
	for (const key of names) {
		const bins = raw[key];
		if (bins !== undefined) {
			if (!Array.isArray(bins) || bins.length !== 256 || !bins.every(n => Number.isSafeInteger(n) && n >= 0))
				throw new Error("Invalid histogram");
			data.histograms[key] = bins;
		}
		const summary = raw.descriptive?.[key];
		if (summary !== undefined) {
			if (!summary || !Object.keys(labels).every(k => summary[k] === null || Number.isFinite(summary[k])) ||
				!summary.percentiles || !Object.values(summary.percentiles).every(Number.isFinite))
				throw new Error("Invalid metrics");
			data.metrics[key] = summary;
		}
	}
	return data;
}
