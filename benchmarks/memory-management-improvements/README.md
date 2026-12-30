# Memory Management Improvements in Batchpix

[Read the six-page PDF](batchpix.pdf) · [Overleaf source archive](batchpix-overleaf.zip) · [Summary statistics](summary.csv)

The study compares production builds of `df91d0a` (baseline) and `9db0ab2` (revised). The paper is a project technical report. The measurements describe these builds, browser and workloads.

The [later WASM file handle study](../wasm-file-handles/README.md) measures the effect of closing output files on different workloads. It reports peak PSS above a warmed-up baseline. This paper reports total peak PSS.

## Typeset the paper

Upload `batchpix-overleaf.zip` as a new Overleaf project and select pdfLaTeX. The only required files are `main.tex` and `results.tex`. Both diagrams use TikZ and references are inline. From this directory, a local equivalent is

```sh
pdflatex -halt-on-error main.tex
pdflatex -halt-on-error main.tex
```

## Audit the results

Run `python3 analyze.py` in this directory with Python 3. No external Python packages are required for analysis. The script checks the group sizes, memory snapshots, and agreement of output digests in the matched block. It regenerates `summary.csv` and the numeric exhibits in `results.tex`. Narrative values refer to the archived observations and require editorial review if the data change.

| Input | Runs | Design |
|---|---:|---|
| [PPM](ppm.jsonl) | 24 | 1, 10, 50, 100 copies of miles.ppm, invert |
| [JPEG](jpeg.jsonl) | 6 | 100 copies of thinking.jpeg, invert |
| [Matched inputs](data/) | 24 | 20 copies, PPM and PNG with equal RGB samples, invert and default blur |

Each group has three trials per revision. The first 30 observations predate the filter field and use invert. Each remaining record includes the filter and an output digest. The digest covers the concatenation of sorted entry names and their decompressed contents. Each matched workload has one common digest across all six runs. ZIP metadata is excluded. The control checks equality between revisions for each workload separately.

The matched PPM inversion block was rerun in full to exclude overlap with a diagnostic browser. Only the isolated replacement is included. No individual runs were selected by performance. Timings are seconds in the CSV and milliseconds in the JSONL files. Memory units appear in field names. Aggregates use the median of per-run quantities and relative changes use unrounded medians. The interactive Spanish report in [the dashboard](benchmark-dashboard.html) covers the original 30 runs.

## Repeat the experiment

Run from the repository root on Linux with Node 22, Git history for both revisions and access to Chromium process counters in `/proc`. The original runs used Chromium 158.0.8127.0. Set `CHROMIUM_PATH` to select a specific executable. The scripts build both revisions in temporary directories and use the frontend dependencies installed in this checkout.

```bash
npm ci --prefix frontend
tools=$(mktemp -d)
npm install --prefix "$tools" playwright@1.66.1
"$tools/node_modules/.bin/playwright" install chromium
export NODE_PATH="$tools/node_modules"
study=benchmarks/memory-management-improvements
builds=$(bash "$study/build.sh")
results=$(mktemp -d)
node "$study/run.cjs" "$builds" "$results/ppm.jsonl"
SIZES=100 FIXTURE=assets/exportedPics/thinking.jpeg node "$study/run.cjs" "$builds" "$results/jpeg.jsonl"
node "$study/report.cjs" "$results/ppm.jsonl" "$results/jpeg.jsonl" > "$results/dashboard.html"
```

For the matched block, continue in the same shell with Pillow installed (13.0.0 in this study). Use a fresh results directory for each experiment because the runner appends observations.

```bash
bash "$study/matched.sh" "$builds" "$results/data"
cp "$study/analyze.py" "$results/"
python3 "$results/analyze.py"
```

The script verifies identical RGB samples before timing. It runs the two formats and two filters sequentially and alternates revision order within each block. Keep other Chromium instances and CPU-intensive tasks closed during measurement. Use a separate copy of the benchmark directory when analyzing new data to preserve the recorded runs.
