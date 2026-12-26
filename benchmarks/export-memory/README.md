# Export memory in Batchpix

[Five-page paper](batchpix-export-memory.pdf) · [Overleaf sources](batchpix-export-memory-overleaf.zip) · [All trials](results.jsonl) · [Summary CSV](summary.csv)

The study compares the original [JSZip Blob download](https://github.com/SNManja/Batchpix/blob/4e0de73/frontend/src/storage/OutputStorage.ts) with the [zip.js streaming exporter](../../frontend/src/export/ZipExporter.ts) and [direct folder export](../../frontend/src/export/FolderExporter.ts). The [timing study](../streaming-zip-export/README.md) separately compares elapsed time with alternating methods.

## Additional memory during export

| Batch | ZIP Blob (MiB) | ZIP Stream (MiB) | Folder (MiB) |
|---|---:|---:|---:|
| JPEG × 20 | 464.6 | 156.7 | 61.9 |
| JPEG × 100 | 2,384.6 | 204.1 | 226.8 |
| JPEG × 200 | 4,727.3 | 169.2 | 194.3 |
| PPM × 20 | 52.8 | 82.9 | 19.0 |
| PPM × 100 | 206.6 | 127.9 | 48.6 |
| PPM × 200 | 409.8 | 140.2 | 72.1 |

Each cell reports the median increase in Chromium PSS above the prepared batch across three runs. Folder used the least additional memory in four groups. Stream had lower medians at 100 and 200 JPEGs. At 200 JPEGs the ranges overlap, so the ranking was sensitive to the run.

Folder had the lowest median elapsed time in all six groups. For 200 JPEGs the empty-directory scan took 159 ms and copying took 7.93 s. Scanning again with all 200 paths occupied took 294 ms, measured separately. With 200 PPMs, direct export saved time but left 154.18 MiB of files compared with 69.31 MiB for Stream.

## Measurement

- **Fixtures.** Copy one source file into 20, 100 or 200 distinct OPFS files. Launch a fresh, headless Chromium with a temporary on-disk profile for each trial. An excluded pilot using private contexts hit the OPFS quota at 100 JPEGs.
- **Design.** Three passes per method, JPEG before PPM at each size. Reverse the size order on the second pass. The original 36 ZIP records are preserved verbatim. The 18 Folder trials were collected separately with the same fixtures and sampling method. The order was Stream, Blob, then Folder. Each combination has three independent observations.
- **Baseline.** After preparing the batch, request renderer garbage collection, wait 250 ms and take the median of five idle readings. PSS sums proportional set size from Linux `/proc/<pid>/smaps_rollup` for the processes listed by Chromium DevTools.
- **Peak.** Pause 15 ms between completed reads. The JSONL records the sample count and maximum gap including endpoints. Short peaks can escape detection. The browser includes workers and storage buffers. React, preprocessing, verification and the Node runner are outside the measured interval.
- **Blob.** JSZip 3.10.1 requests DEFLATE level 9 for all files. Measurement ends at completed browser download.
- **Stream.** zip.js 2.29.0 uses STORE for JPEG and requests DEFLATE level 6 for PPM. A simulated picker supplies a writable OPFS file. Measurement ends after closing the destination.
- **Folder.** A simulated picker supplies an empty OPFS directory. Inspection starts at the first checking callback and includes plan revalidation. Copy includes destination checks during writing and ends after the last close. Total time includes Playwright overhead. Folder size sums file lengths, excluding disk allocation overhead.
- **Conflict scan.** After verification, the runner inspects the same directory again. All paths exist and the first numbered alternatives are free. It stops at the review callback, checks the conflict count and cancels. This warm read-only scan excludes user input, rendering and writes. It is outside export time and PSS sampling.
- **Integrity.** Check file counts, paths, lengths and every output byte. Also check ZIP entry CRCs. Only successful trials emit a row. The analysis reads the historical `zipBytes` field and the new `outputBytes` field as logical output length.

The library, compression settings and destination all change together. These measurements cannot isolate streaming alone. A real external drive, mixed input or a different browser may behave differently. The median of per-trial differences can differ from the difference of the peak and idle medians. The observed ranges describe three runs each.

## Reproduce

Use Linux with permission to read the child processes’ memory statistics, a checkout including commit `4e0de73`, Node 22 and Python 3. Allow several GiB of available RAM and disk space for the largest Blob case. The recorded environment used an Intel i7-4790K, 7.7 GiB RAM, Node 22.23.1, Playwright 1.66.1 and Chromium 158.0.8127.0. Set `CHROMIUM_PATH` to select a specific executable. The streaming ZIP implementation was measured at `9663751` (same frontend as `ec42e76`). Folder was measured at `bba31bf`. The runner builds Stream and Folder from the checkout.

Run from the repository root. To keep the paper’s inputs intact, the commands below write new data and exhibits into a temporary directory.

```sh
set -e
npm ci --prefix frontend
tools=$(mktemp -d)
npm install --prefix "$tools" playwright@1.66.1
"$tools/node_modules/.bin/playwright" install chromium
study=benchmarks/export-memory
export NODE_PATH="$tools/node_modules"
node "$study/run.cjs" stream > "$tools/results.jsonl"
node "$study/run.cjs" blob >> "$tools/results.jsonl"
node "$study/run.cjs" folder >> "$tools/results.jsonl"
python3 "$study/summary.py" "$tools/results.jsonl"
```

## Paper and audit

Run `python3 benchmarks/export-memory/summary.py` to check the 54 archived records and regenerate the CSV and LaTeX exhibits. Passing a data file writes the exhibits next to that file. Use `benchmarks/export-memory/build.sh` with pdfLaTeX, Latin Modern, Charter, TikZ and the standard LaTeX packages to rebuild the PDF and Overleaf archive. The charts, tables and headline figures use unrounded measurements. Review the narrative if replacing the dataset.
