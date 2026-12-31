# How many threads should Batchpix Web use?

[Interactive explorer](explorer.html) · [All 660 configurations](summary.csv) · [Reproduction steps](#how-to-reproduce)

Download the HTML file and open it locally to compare workload, resolution and timing boundaries. The charts work offline.

**Six row threads were the most consistent choice on this eight-logical-processor desktop.** Six came within 5% of the fastest median callback time in 52 of 55 workloads and sizes. Eight did so in 47 cases and four in 26. The largest measured improvement over one thread was **57.1% less time** for a 31 × 31 Gaussian at 1080p, from 894.5 to 384.0 ms with eight threads.

**Product recommendation.** Keep automatic selection as the default. Test a six-thread cap on similar desktops before changing the current cap of four across devices. A lower manual limit could help people sharing CPU time with other applications. Exposing eight threads as a universal “fast” mode would be misleading. This study gives little reason to add a per-filter policy before testing on more hardware. Keep thread preferences local to the device so shared pipelines remain portable.

## Browser results

Each row summarizes 55 cases, one for each combination of workload and resolution. “Near best” counts cases where the median was at most 1.05 times the lowest median for that case. This is a practical tolerance, not a statistical test. The speedups compare with one row thread. Efficiency uses callback speedup divided by the number of row threads.

| Threads | Filter speedup | Callback speedup | Efficiency | Fastest | Near best |
|---:|---:|---:|---:|---:|---:|
| 1 | 1.00× | 1.00× | 100% | 1 | 6 |
| 2 | 1.58× | 1.21× | 60.3% | 3 | 9 |
| 3 | 1.95× | 1.30× | 43.2% | 2 | 18 |
| 4 | 2.13× | 1.34× | 33.6% | 0 | 26 |
| **6** | **2.57×** | **1.42×** | 23.7% | 24 | **52** |
| 8 | 2.40× | 1.39× | 17.3% | **25** | 47 |

Eight won one more case outright. The size of its losses mattered. Six missed the 5% target only for a 256 × 256 inversion, where one thread saved 0.8 ms, and the median filter at 1080p and 1440p, where eight threads saved about 32 ms each. With a wider 10% tolerance, six qualified in 54 cases, eight in 51 and four in 42.

### What a caller waits for at 1080p

Median callback latency in milliseconds. Lower is better.

| Workload | 1 | 2 | 3 | 4 | 6 | 8 |
|---|---:|---:|---:|---:|---:|---:|
| Invert | 201.3 | 194.5 | 193.3 | 194.1 | 193.6 | **192.9** |
| Brightness | 220.3 | 206.8 | 202.9 | 199.4 | **197.0** | 198.3 |
| Gamma | 283.4 | 238.9 | 227.2 | 223.5 | **212.6** | 213.4 |
| Gaussian 3 | 290.0 | 242.6 | 224.9 | 231.6 | 219.3 | **218.4** |
| Gaussian 7 | 351.0 | 276.3 | 261.2 | 255.6 | 242.8 | **240.2** |
| Gaussian 15 | 519.3 | 376.9 | 355.0 | 312.9 | 293.4 | **283.1** |
| Gaussian 31 | 894.5 | 567.3 | 486.2 | 443.7 | 394.4 | **384.0** |
| Median | 607.8 | 529.3 | 459.3 | 391.0 | 333.0 | **301.2** |
| Sobel | 374.0 | 293.3 | 272.8 | 268.5 | **254.5** | 347.1 |
| Sharpen | 254.9 | 218.3 | 212.8 | 210.7 | 207.2 | **206.1** |
| Gamma → blur → sharpen | 508.2 | 373.4 | 319.7 | 318.0 | **289.4** | 301.0 |

**Why inversion barely changes.** At one thread, inversion occupied 16.4 ms of a 201.3 ms call. Even eliminating that entire filter would leave most of the wait. Gaussian 31 occupied 711.1 ms of 894.5 ms. With eight threads its filter time fell to 200.2 ms. That is a 3.55× filter speedup and a 2.33× callback speedup.

**Why eight can lose.** Sobel at 1080p took 254.5 ms with six threads and 347.1 ms with eight. The middle half of the eight-thread calls ranged from 253.6 to 364.2 ms, compared with 253.5 to 256.7 ms at six. At 720p, eight threads also showed delays of roughly 100 or 200 ms in some runs. The delays appear inside the filter timer. Their cause remains unresolved. All samples were retained.

**Resolution alone is a weak guide.** At 4K, going from four to eight saved 11 ms on inversion and 225 ms on the median filter. For Gaussian 31, six finished in 1,644 ms, ahead of both four (1,777 ms) and eight (1,722 ms).

## Live Preview in the editor

The [editor test](preview.cjs) used the built React demo in Chromium and swapped in the benchmark engine for this session. Playwright inserted JSON for Gaussian 31 on a selected 720p PPM, requesting JPEG output. Whitespace varied between edits to trigger processing without changing the filter. Each edit waited for the previous result. The [90 recorded edits](preview.jsonl) each triggered exactly one engine call after a warmup block.

| Row threads | Engine median | Edit to preview load | Middle 50% of edit-to-load times |
|---:|---:|---:|---:|
| 1 | 426.6 ms | 809.9 ms | 798.6–822.1 ms |
| 2 | 289.2 ms | 676.4 ms | 654.7–687.8 ms |
| 3 | 254.3 ms | 633.9 ms | 626.6–643.6 ms |
| 4 | 275.9 ms | 662.3 ms | 646.6–669.8 ms |
| 6 | 212.5 ms | 595.5 ms | 584.9–607.4 ms |
| 8 | 205.5 ms | 592.5 ms | 581.2–607.0 ms |

From one to eight threads, the engine call took **51.8% less time**. The complete edit-to-load interval fell by **26.8%**. That interval starts immediately before inserting text and ends at the preview image's load event, before any subsequent paint. It includes the [editor's 350 ms delay](../../frontend/src/components/Pipeline/PipelinePanel.tsx), scheduling, storage and image loading. This experiment does not test continuous typing or dropped frames.

Moving from four to six saved about 67 ms per edit. Going from six to eight saved just 3 ms, with overlapping middle ranges. Four also trailed three in this run. A single filter and browser session are insufficient to establish a stable ranking for every preview.

## Costs beyond filtering

The browser starts a pool before it knows which filter will run. A separate probe used a fresh Chromium process for each observation, alternating the order of the two pool sizes over 15 pairs. It changed only the prestart count in the benchmark JS served over localhost and verified the number of workers. Initialization runs from the engine factory call until ready. Browser launch, navigation and loading the JS wrapper precede this timer. PSS growth is the change from before the call to 200 ms after readiness.

| Prestarted workers | Median initialization | Middle 50% | Median PSS growth |
|---:|---:|---:|---:|
| 5 | 59.2 ms | 56.6–60.4 ms | 34 MiB |
| 9 | 87.8 ms | 86.4–95.5 ms | 48 MiB |

The additional four workers cost about 29 ms at startup and 14 MiB here. The 1080p median filter saved about 90 ms per call going from four to eight, while inversion saved only 1.2 ms. Startup is paid once per engine instance. These isolated measurements give an approximate tradeoff, not a measurement of cold page load.

During processing, the highest post-case Chromium PSS sample was 934 MiB. Memory remained allocated across cases, and the largest images ran last. The median across cases of the longest timer gap per call (first taking each case's median) rose from 8.4 ms at four threads to 9.2 ms at six and 10.4 ms at eight. The signal is small relative to the 8 ms sampling interval.

### Does a smaller pool change the result?

A [follow-up](pools.jsonl) gave each configuration exactly one coordinator plus the requested row threads. Three fresh sessions per pool size ran in rotating order. Each session warmed the one-thread reference and target configuration, then recorded five calls per workload at 1080p. The harness verified worker counts and the same hashes as the main study. These 180 extra calls are separate from the main matrix.

| Row threads / pool | Gaussian 31 | Median | Sobel | Chain | PSS growth at startup |
|---|---:|---:|---:|---:|---:|
| 4 / 5 | 454.6 ms | 391.9 ms | 269.0 ms | 319.2 ms | 34 MiB |
| 6 / 7 | 420.0 ms | 321.9 ms | 253.3 ms | 289.0 ms | 42 MiB |
| 8 / 9 | 388.7 ms | 295.9 ms | 250.0 ms | 285.1 ms | 48 MiB |

Six threads in a seven-worker pool improved all four medians relative to the production-sized pool. Eight won all four in this shorter experiment. Its Sobel latency was much steadier here (middle half 248.6–252.2 ms). The earlier regression did **not** reproduce consistently. Repeating across browser sessions matters before assigning a cause or adopting a fixed cap.

## Native C++ as a reference

The comparison below uses the **processing** timer inside C++ on both platforms. It answers whether scaling in the test harness predicts scaling in the web product. The web callback adds a small amount of dispatch overhead. No browser UI time appears in this table.

| 1080p workload | Web 1 | Web 4 | Web 6 | Web 8 | Native 1 | Native 4 | Native 6 | Native 8 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Invert | 201.1 | 193.9 | 193.2 | 192.7 | 156.7 | 151.9 | 152.0 | 152.4 |
| Gaussian 31 | 894.3 | 443.5 | 394.1 | 383.7 | 714.9 | 366.3 | 320.8 | 310.5 |
| Median | 607.5 | 390.8 | 332.7 | 300.9 | 510.6 | 274.3 | 239.3 | 229.0 |
| Sobel | 373.7 | 268.2 | 254.2 | 346.8 | 284.5 | 211.1 | 201.2 | 200.5 |
| Chain | 507.9 | 317.8 | 289.2 | 300.6 | 383.0 | 236.3 | 217.1 | 212.7 |

Across all 55 native cases, six threads finished within 5% of the fastest median processing time in 54 cases. Eight did so in 47. The geometric mean processing speedups were 1.43× and 1.42× respectively. All 55 reference output hashes matched between native and WebAssembly.

A wall-clock interruption occurred during the native 4K median filter run. Block 9 contained an 8,149 ms observation at four threads. The recorded results include it. Removing that entire block as a sensitivity check moved the four-thread median from 983.6 to 979.7 ms and left all six counts in the same order. Browser measurements finished before the interruption.

At 1080p, the chain gained 4.4 ms going from six to eight threads in native C++ and lost 11.4 ms in Chromium. Sobel showed an even larger divergence. Native measurements are useful for checking engine changes. Choosing a browser default requires measuring the browser build.

![Change in processing time from four to eight threads by platform and image size](scaling.svg)

Each cell compares the same filter and resolution on one platform. Positive values mean shorter processing time. The [full table](summary.csv) includes all six thread counts and separates processing from filtering.

## What we timed

The main matrix contains 9,900 timed calls across 660 configurations, split evenly between web and native. The startup, pool-size and editor experiments are additional. The main result is **browser callback latency**. It starts when JavaScript calls `processImage` and ends when the callback runs. This is the time a caller waits with a validated pipeline, a warm engine and an input already in MEMFS. File upload, pipeline construction, drawing a preview, ZIP export and download are outside this interval.

Two nested C++ timers make the native comparison meaningful.

- **Processing** covers `processSingleImage`, including reading the PPM, pixel conversions, filtering and writing the output. Chromium uses MEMFS. The native reference uses a temporary directory with warm filesystem caches. No process launch is timed.
- **Filtering** covers `Pipeline::apply`, including image copies, allocations, splitting rows, creating and joining threads and any serial work inside the pipeline.

The 8 ms timer on the main thread measures the longest gap between ticks during each browser call, including the final partial interval. This is a scheduling probe. It cannot tell us the frame rate or input latency of the React editor. Small calls can end before the first tick.

## Design

Chromium 158.0.8127.0 ran headless on Linux under WSL2 with an Intel Core i7-4790K and eight visible logical processors. Emscripten 4.0.23 and GCC 13.3 compiled the same C++ engine at -O3. The browser and native runs were sequential. This is one machine, one browser and one image family. Results may differ on mobile, battery power, other CPU architectures or a busy desktop.

The [production build](../../engine/wasm/build.mk) starts five workers. One coordinates the image and at most four split rows. The study build prestarts nine for every processing run, including the four-thread measurements. **The study isolates row count with a fixed pool.** We compare pool sizes separately at startup. The shipped frontend and its defaults are unchanged.

| Dimension | Values |
|---|---|
| Row threads | 1, 2, 3, 4, 6, 8 |
| Image size | 256 × 256, 1280 × 720, 1920 × 1080, 2560 × 1440, 3840 × 2160 |
| Point operations | Invert, brightness (+0.05), gamma (1.2) |
| Gaussian blur | 3, 7, 15, 31 pixels per side, sigma = (size − 1) / 6 |
| Other filters | Median 3 × 3, grayscale Sobel (scale 0.25), sharpen (amount 0.5) |
| Chain | Gamma → Gaussian 7 × 7 → sharpen, with the parameters above |

[Source image](../../pics/gato.ppm) resized by nearest neighbor to each target shape outside the timer. Stretching the same photograph controls the input, though repeated pixels can influence content-dependent filters such as median. The [matrix](matrix.cjs) defines the exact byte generation and parameter values.

For each workload and size, the runner warms every thread count once, then runs 15 blocks containing each count once. The order rotates through a six-block balanced design with a workload and size offset. The final three blocks repeat part of the cycle. Each configuration has 15 observations. Cases run in fixed order, so compare counts within a case before comparing different sizes. The 15 repetitions measure local variation, not variation across devices.

One thread processes rows directly on the coordinator. Multi-thread runs dispatch N workers per parallel pass. The coordinator waits for those workers. The browser harness counts the actual pthread dispatches, including two passes for the larger Gaussian kernels, three for Sobel and four for the chain. Every output must match the SHA-256 of the same platform's single-thread warmup. The runners stop on a mismatch. This checks reproducibility across counts independently on each platform.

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
