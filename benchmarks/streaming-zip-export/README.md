# Streaming ZIP export in Batchpix

This study measures elapsed export time from a prepared OPFS batch to a completed local ZIP. Each row reports the median of four trials per method. Positive size changes mean the new archive is larger.

| Fixture | Files | Blob (ms) | Stream (ms) | Time saved | ZIP size change |
|---|---:|---:|---:|---:|---:|
| thinking.jpeg | 20 | 150.5 | 113.0 | 24.9% | +0.24% |
| perito_moreno.png | 20 | 1,101.5 | 242.5 | 78.0% | +0.02% |
| miles.ppm | 20 | 2,629.5 | 448.0 | 83.0% | +2.26% |
| miles.ppm | 100 | 13,009.5 | 2,275.5 | 82.5% | +2.26% |

### Reduction in median export time

```text
20 JPEG   █████                    24.9%
20 PNG    ████████████████         78.0%
20 PPM    █████████████████        83.0%
100 PPM   █████████████████        82.5%
```

## Method

[run.cjs](run.cjs) bundles the original OutputStorage from commit `4e0de73` and the [streaming exporter](../../frontend/src/export/ZipExporter.ts) from the checkout with esbuild. The recorded streaming implementation is in commit `6cedbb1`. Both receive the same OPFS handles. Each fixture is copied under distinct names without image processing. Playwright alternates which method runs first in each pair and reuses one headless Chromium instance. All trials, including first runs, are in [results.jsonl](results.jsonl).

- **Blob** uses JSZip 3.10.1 with DEFLATE level 9. Timing ends when Playwright reports a completed browser download.
- **Stream** uses zip.js 2.29.0 with STORE for JPEG and PNG and DEFLATE requested at level 6 for PPM. A simulated picker returns a real writable OPFS handle. Timing ends when the destination closes.
- **Verification** runs outside the timed interval. The runner opens every archive, checks the entry count and compares every extracted file byte for byte with the fixture. A mismatch stops collection.

These measurements include the different destination mechanisms, compression settings and library implementations. They exclude user interaction, React rendering, image processing and verification. The OPFS destination approximates a local file. Real disk performance and browser download handling can differ. Four trials on one browser with repeated fixtures give a local comparison. This study measures neither peak RAM nor the effect of streaming alone.

## Reproduce

Run from the repository root with Git history including `4e0de73`, Node 22 and Python 3. The recorded environment used Linux, Chromium 158.0.8127.0 and Playwright 1.66.1. Set `CHROMIUM_PATH` to use a specific Chromium executable.

```sh
npm ci --prefix frontend
tools=$(mktemp -d)
npm install --prefix "$tools" playwright@1.66.1
"$tools/node_modules/.bin/playwright" install chromium
study=benchmarks/streaming-zip-export
NODE_PATH="$tools/node_modules" node "$study/run.cjs" > "$tools/results.jsonl"
python3 "$study/summary.py" "$tools/results.jsonl"
```

Run `python3 benchmarks/streaming-zip-export/summary.py` to summarize the archived measurements.
