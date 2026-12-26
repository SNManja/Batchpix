# Memory Management Improvements in Batchpix

[Read the six-page PDF](batchpix.pdf) · [Overleaf source archive](batchpix-overleaf.zip) · [Summary statistics](summary.csv)

The study compares production builds of `df91d0a` (baseline) and `9db0ab2` (revised). The paper is a project technical report. The measurements describe these builds, browser and workloads.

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

Follow the [benchmark setup](../README.md) from the repository root to install the frontend dependencies, set `NODE_PATH` for Playwright and prepare `builds`. Run the two original experiments with the repository root as the working directory. For the matched block, use Python with Pillow (13.0.0 in this study) and an empty destination.

```sh
matched=$(mktemp -d)
bash benchmarks/memory-management-improvements/matched.sh "$builds" "$matched"
```

The script verifies identical RGB samples before timing. It runs the two formats and two filters sequentially and alternates revision order within each block. Keep other Chromium instances and CPU-intensive tasks closed during measurement. Use a separate copy of the benchmark directory when analyzing new data to preserve the recorded runs.
