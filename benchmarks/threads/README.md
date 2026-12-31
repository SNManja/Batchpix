# How many threads should Batchpix Web use?

[Read the paper](batchpix-thread-scaling.pdf) · [Overleaf project](batchpix-thread-scaling-overleaf.zip) · [LaTeX source](main.tex) · [Offline explorer](explorer.html) · [Summary CSV](summary.csv)

The paper covers 9,900 measured calls in Chromium and native C++, plus separate experiments on worker pools and Live Preview. Six row threads came within 5% of the fastest browser median in 52 of 55 cases on the test desktop.

The [web build](../../engine/wasm/build.mk) now prestarts seven workers. One coordinates each image and up to six process rows. The study used nine workers to test up to eight row threads. Native automatic selection is unchanged.

## Build the paper

From the repository root, run `bash benchmarks/threads/build.sh` with Python 3.8+ and pdfLaTeX (Latin Modern, Charter, TikZ, microtype and caption). This regenerates tables and charts from the checked-in data, compiles the PDF twice and packages the LaTeX files. To compile in Overleaf, upload the ZIP and select pdfLaTeX. Download the HTML file to explore the measurements offline.

## How to reproduce

Use Linux with readable /proc, Node.js 22, Python 3.8+, CMake 3.20+, a C++17 compiler, Make and the repository submodules. Activate Emscripten 4.0.23 in the shell. Install the frontend dependencies with `npm --prefix frontend ci` for the Live Preview test. From the repository root, build both targets and install the browser driver in the build directory.

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --target imgengine_core -j 4
make -f benchmarks/threads/build.mk wasm
g++ -std=c++17 -O3 -DNDEBUG -Iengine/include -Iengine/third_party -Ibuild/engine/generated \
  benchmarks/threads/native.cpp build/libimgengine_core.a -pthread -o build/thread-study/native
npm install --prefix build/thread-study playwright-core@1.66.1
export NODE_PATH="$PWD/build/thread-study/node_modules"
export CHROME=/path/to/chromium
```

Keep the machine idle. Run the following commands one at a time. The redirects replace the recorded data, so use a separate checkout to keep the original measurements.

```sh
D=benchmarks/threads
node "$D/browser.cjs" --startup > "$D/startup.jsonl"
node "$D/browser.cjs" > "$D/web.jsonl"
node "$D/native.cjs" > "$D/native.jsonl"
node "$D/browser.cjs" --pools > "$D/pools.jsonl"
npm --prefix frontend run build:demo
node "$D/preview.cjs" > "$D/preview.jsonl"
python3 "$D/report.py"
```

For a quick test use `ROUNDS=1 ONLY=256x node benchmarks/threads/browser.cjs` or the same command with `native.cjs`. The report generator requires the full matrix.

## Data dictionary

- [Web samples](web.jsonl) and [native samples](native.jsonl) start with a metadata line. Each subsequent line records one size and workload with input and reference hashes. Each sample contains block, row threads, filter ms and processing ms. Web samples append callback ms and maximum timer gap ms.
- Web PSS is proportional set size across Chromium processes sampled after each case. Native peak RSS is the high-water mark for the case process in KiB. They use different accounting and sampling windows. Neither isolates per-thread allocation.
- [Startup observations](startup.jsonl) contain round, prestarted workers, initialization ms and browser PSS in MiB before and after initialization.
- [Summary CSV](summary.csv) contains medians, inclusive quartiles and interpolated 90th percentiles. Speedup is the one-thread median divided by the N-thread median. Parallel efficiency is speedup divided by N, not measured CPU utilization. Time saved is one minus the ratio of new to baseline medians. Aggregate speedups use the geometric mean of per-case ratios, giving each workload and size equal weight.
