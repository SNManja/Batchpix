# Live preview in Batchpix

[Paper](batchpix-live-preview.pdf) · [Overleaf project](batchpix-live-preview-overleaf.zip) · [Batch summary](summary.csv) · [Editing summary](editor.csv)

This study asks when to suggest switching off automatic batch processing. It uses the [production scheduler](../../frontend/src/engine/BatchScheduler.ts) and separately drives the [Live preview switch](../../frontend/src/components/Pipeline/PipelinePanel.tsx) in the demo. It does not change the application.

The [WASM file handle study](../wasm-file-handles/README.md) reuses the batch runner to compare memory and processing time before and after the file handle fix. The editor measurements here cover the original full-batch mode, now called **Auto Process**.

## How to read the results

A practical starting point is a dismissible suggestion after two consecutive automatic batches at or above one second each. This excludes the 350 ms timer. On this machine the same single inversion already took 1.44 s on one 4K JPEG. For five 720p JPEGs, one inversion still fit within one second. Manual processing remains the user's choice.

| One inversion, same input and output format | Last observed below 1 s | First observed at or above 1 s |
|---|---:|---:|
| JPEG 720p | 5 files | 6 files |
| JPEG 1080p | 2 files | 3 files |
| JPEG 4K | None | 1 file |
| PNG 1080p | 1 file | 2 files |

A matched JPEG experiment varies quality to keep files near 330 kB at three resolutions. It complements the lossless PNG versus PPM comparison at identical pixel values. Median times were 177 ms at 720p, 348 ms at 1080p and 1,152 ms at 4K. Quality and resolution both change in the matched series. The comparison tests the limits of a byte-only predictor.

On 59 cases, a leave-one-configuration-out estimate using pixels and codec missed four of the 29 slow cases and raised zero false alerts. File bytes alone missed five and raised seven false alerts. On five 720p JPEGs edited every 500 ms, the median wait for the final selected image was 2.14 s. At 100 ms spacing, the switch coalesced the edits into one run and the wait fell to 1.32 s.

## Evidence and limits

- [Main sweep](results.jsonl) and [boundary sweep](boundary.jsonl) contain three timed runs per case after a warm-up. Each sweep uses a fresh browser. Runs within each sweep share the browser, worker pool, heap and caches. Reported memory is sampled whole-browser PSS. Do not interpret it as the cost of one image.
- [Editor traces](editor.jsonl) record five JSON edits per burst, with the last JPEG selected. Whitespace between JSON tokens varies by repetition to avoid returning to the exact document already processed. The engine observes each started document and records its release. A capture listener timestamps image load. The original one-file, 1000 ms group included a burst where the final two edits came about 24 ms apart. We replaced all three bursts in this group using a fresh session and browser-clock scheduling. The original group is archived in [excluded.jsonl](excluded.jsonl). The runner now schedules all edits on the browser clock. The analysis checks for drift of 75 ms or more from the target relative to the first edit. Only the built-in 350 ms delay was measured. The paper's alternatives are simulations.
- Source files use distinct names and identical content within each batch. Except for black and seeded noise, the source is [mountain.jpg](../../assets/exportedPics/mountain.jpg). All fixtures are constructed before timing. The engine callback covers decode, filters and encode together.
- The study measures latency on one desktop. A one-second processing budget is a proposed UX target. The data do not establish user preferences or a portable cutoff.

## Reproduce

Use Linux with readable child-process PSS, Node 22, Python 3 and the checked-in WASM. The recorded checkout was 0b3fd57 with Chromium 158.0.8127.0 and Playwright 1.66.1. The measured WASM SHA-256 was 237eee58ec31ad473e223108ccc295bb4f5d09fc63db1e71e104beb80a8ff445.

From the repository root start the demo with `npm ci --prefix frontend` followed by `npm run demo`. Keep it running. In another terminal run these commands sequentially. They keep new data separate from the archived measurements.

```sh
set -e
study=benchmarks/live-preview
out=$(mktemp -d)
npm install --prefix "$out" playwright@1.66.1
"$out/node_modules/.bin/playwright" install chromium
export NODE_PATH="$out/node_modules"
export BATCHPIX_URL=http://localhost:5173/
node "$study/run.cjs" > "$out/results.jsonl"
node "$study/editor.cjs" > "$out/editor.jsonl"
node "$study/run.cjs" --boundary > "$out/boundary.jsonl"
python3 "$study/summary.py" "$out"
echo "$out"
```

Set CHROMIUM_PATH to use a specific executable. Adjust BATCHPIX_URL to the actual demo origin, keeping the trailing slash. Allow several minutes and several GiB of free memory. Keep the browser foregrounded and avoid other heavy activity.

## Data dictionary

- Batch fields `w`, `n`, `filter`, `src`, `dst`, `kind` identify width (16:9), count, operation, input and output encodings and content. Numeric filters repeat invert. b3 and b9 denote blur kernel sizes. jpg uses quality 0.92, low uses 0.35 and matched targets 330,000 bytes.
- `input`, `rgb`, `output` are total logical bytes across the batch. RGB is width × height × 3 per file. The derived column float_rgb_per_file counts 12 bytes per pixel for a single [float RGB working raster](../../engine/include/core/image.hpp). The [pipeline](../../engine/src/pipeline/pipeline.cpp) can hold multiple rasters. Neither calculation measures peak RAM. `base` and `peak` are KiB. `samples` counts PSS reads after the baseline.
- `read`, `wasm`, `write`, `ms` and `gap` are milliseconds. The gap is the longest interval observed by a 10 ms timer, including the last partial interval. Stage times are accumulated over the batch. Medians are computed separately.
- Editor timestamps share the browser performance clock in milliseconds. The summary rounds medians. Stale time counts the part of a run after a newer edit arrived. Wait and load are relative to the final insertion request. Total is the sum of pipeline lifetimes.

Run `python3 benchmarks/live-preview/summary.py` to validate and regenerate the archived CSV and LaTeX exhibits. Run `benchmarks/live-preview/build.sh` with pdfLaTeX, Latin Modern, Charter and TikZ to rebuild the paper and Overleaf ZIP. Review the prose if replacing the data.
