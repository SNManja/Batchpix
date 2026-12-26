# ZIP export memory in Batchpix

[Four-page paper](batchpix-zip-memory.pdf) · [Overleaf sources](batchpix-zip-memory-overleaf.zip) · [All trials](results.jsonl) · [Summary CSV](summary.csv)

The study compares the original [JSZip Blob download](https://github.com/SNManja/Batchpix/blob/4e0de73/frontend/src/storage/OutputStorage.ts) with the current [zip.js streaming exporter](../../frontend/src/export/ZipExporter.ts). The [timing study](../streaming-zip-export/README.md) separately compares elapsed time with alternating methods.

## Additional memory during export

| Batch | Blob MiB | Stream MiB | Reduction |
|---|---:|---:|---:|
| JPEG 20 | 464.6 | 156.7 | 66.3% |
| JPEG 100 | 2384.6 | 204.1 | 91.4% |
| JPEG 200 | 4727.3 | 169.2 | 96.4% |
| PPM 20 | 52.8 | 82.9 | -57.0% |
| PPM 100 | 206.6 | 127.9 | 38.1% |
| PPM 200 | 409.8 | 140.2 | 65.8% |

For a 941 MiB archive of 200 JPEGs, the additional peak fell by **96.4%**. Including the idle footprint, median total browser PSS fell from 4,920.4 to 359.5 MiB (92.7%). The 20-file PPM batch was the exception. Stream used 30.1 MiB more than Blob. At 100 and 200 PPM files the ranking reversed.

Additional memory is the highest sampled Chromium PSS during export minus the idle baseline within that trial. The table compares group medians. A negative reduction means Stream used more RAM. The PDF and CSV also report total browser peaks.

## Measurement

- **Fixtures.** Copy one source file into 20, 100 or 200 distinct OPFS files. Launch a fresh, headless Chromium with a temporary on-disk profile for each trial. An excluded pilot using private contexts hit the OPFS quota at 100 JPEGs.
- **Design.** Three passes per method, JPEG before PPM at each size. Reverse the size order on the second pass. The original 18 streaming trials were retained and labeled `stream`. The 18 historical exporter trials ran in a later session. Each combination has three independent observations.
- **Baseline.** After preparing the batch, request renderer garbage collection, wait 250 ms and take the median of five idle readings. PSS sums proportional set size from Linux `/proc/<pid>/smaps_rollup` for the processes listed by Chromium DevTools.
- **Peak.** Pause 15 ms between completed reads. The JSONL records the sample count and maximum gap including endpoints. Short peaks can escape detection. The browser includes workers and storage buffers. React, preprocessing, verification and the Node runner are outside the measured interval.
- **Blob.** JSZip 3.10.1 requests DEFLATE level 9 for all files. Measurement ends at completed browser download.
- **Stream.** zip.js 2.29.0 uses STORE for JPEG and requests DEFLATE level 6 for PPM. A simulated picker supplies a writable OPFS file. Measurement ends after closing the destination.
- **Integrity.** Reopen each ZIP after measurement and compare entry count, paths, lengths, CRCs and every extracted byte. Only successful trials emit a JSONL row.

The library, compression settings and destination all change together. These measurements cannot isolate streaming alone. A real external drive, mixed input or a different browser may behave differently. The median of per-trial differences can differ from the difference of the peak and idle medians. The observed ranges describe three runs each.

## Reproduce

Use Linux with permission to read the child processes’ memory statistics, a checkout including commit `4e0de73`, Node 22 and Python 3. Allow several GiB of available RAM and disk space for the largest Blob case. The recorded environment used an Intel i7-4790K, 7.7 GiB RAM, Node 22.23.1, Playwright 1.66.1 and Chromium 158.0.8127.0. Set `CHROMIUM_PATH` to select a specific executable. The frontend at `9663751` matches `ec42e76`.

Run from the repository root. To keep the paper’s inputs intact, the commands below write new data and exhibits into a temporary directory.

```sh
set -e
npm ci --prefix frontend
tools=$(mktemp -d)
npm install --prefix "$tools" playwright@1.66.1
"$tools/node_modules/.bin/playwright" install chromium
study=benchmarks/zip-memory
export NODE_PATH="$tools/node_modules"
node "$study/run.cjs" stream > "$tools/results.jsonl"
node "$study/run.cjs" blob >> "$tools/results.jsonl"
python3 "$study/summary.py" "$tools/results.jsonl"
```

## Paper and audit

Run `python3 benchmarks/zip-memory/summary.py` to check the 36 archived records and regenerate the CSV and LaTeX exhibits. Passing a data file writes the exhibits next to that file. Use `benchmarks/zip-memory/build.sh` with pdfLaTeX, Latin Modern, Charter, TikZ and the standard LaTeX packages to rebuild the PDF and Overleaf archive. The charts, tables and headline figures use unrounded measurements. Review the narrative if replacing the dataset.
