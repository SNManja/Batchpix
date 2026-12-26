// Render one JSONL file per workload into a standalone, offline report.
const { readFileSync } = require("node:fs");
const assert = require("node:assert/strict");

const metrics = [
	["RAM · pico al procesar", "MiB", r => r.process.peakKiB / 1024],
	["RAM · aumento desde el inicio hasta el pico de proceso", "MiB", r => (r.process.peakKiB - r.base.pssKiB) / 1024],
	["RAM · antes de cargar", "MiB", r => r.base.pssKiB / 1024],
	["RAM · pico al cargar", "MiB", r => r.load.peakKiB / 1024],
	["RAM · con la comparación abierta", "MiB", r => r.preview.pssKiB / 1024],
	["RAM · pico al exportar ZIP", "MiB", r => r.zip?.peakKiB / 1024],
	["RAM · después de Clear", "MiB", r => r.clear.pssKiB / 1024],
	["Tiempo · carga", "s", r => r.load.ms / 1000],
	["Tiempo · procesamiento", "s", r => r.process.ms / 1000],
	["Tiempo · carga + procesamiento", "s", r => (r.load.ms + r.process.ms) / 1000],
	["Tiempo · exportación ZIP", "s", r => r.zip?.ms / 1000],
	["MEMFS · archivos de trabajo al terminar", "MiB", r => r.process.memfsBytes / 2 ** 20],
	["WASM · tamaño de memoria lineal al terminar", "MiB", r => r.process.wasmBytes / 2 ** 20],
];
const median = xs => (xs[Math.floor(xs.length / 2)] + xs[Math.floor((xs.length - 1) / 2)]) / 2;
function summarize(file) {
	const rows = readFileSync(file, "utf8").trim().split("\n").map(line => JSON.parse(line));
	const revisions = [...new Set(rows.map(r => r.rev))];
	assert.equal(revisions.length, 2);
	const counts = [...new Set(rows.map(r => r.n))].sort((a, b) => a - b);
	const batches = counts.map(n => revisions.map(rev => rows.filter(r => r.n === n && r.rev === rev)));
	const runs = batches[0][0].length;
	assert.ok(batches.flat().every(group => group.length === runs && new Set(group.map(r => r.repeat)).size === runs),
		"Missing or duplicated trials");
	assert.ok(rows.every(r => r.fixture === rows[0].fixture && r.chromium === rows[0].chromium));
	const series = metrics.filter(([, , fn]) => rows.every(r => Number.isFinite(fn(r)))).map(([name, unit, fn]) => {
		const data = batches.map((groups, i) => {
			const values = groups.map(group => group.map(fn).sort((a,b) => a-b));
			const [a,b] = values.map(median);
			return { n: counts[i], values, a, b, change: a > 0 ? (b/a - 1)*100 : null };
		});
		return { name, unit, data };
	});
	return { fixture: rows[0].fixture, chromium: rows[0].chromium, revisions, runs, series };
}
const datasets = process.argv.slice(2).map(summarize);
assert.ok(datasets.length, "Pass a JSONL report");
if (process.env.TABLE) {
	for (const d of datasets) {
		console.log(d.fixture, d.revisions, d.runs, "runs");
		for (const m of d.series) console.log(m.name, m.unit, m.data.map(({n,a,b}) =>
			n + ": " + a.toFixed(2) + " → " + b.toFixed(2)).join(" | "));
	}
} else {
	const template = readFileSync(__dirname + "/template.html", "utf8");
	process.stdout.write(template.replace("/*DATA*/", () => JSON.stringify(datasets).replaceAll("<", "\\u003c")));
}
