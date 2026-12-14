# <img src="docs/images/batchpix-logo.svg" alt="" width="36" height="36" align="absmiddle"> Batchpix [![Engine CI](https://github.com/SNManja/Batchpix/actions/workflows/compile-test-deploy.yml/badge.svg?branch=main)](https://github.com/SNManja/Batchpix/actions/workflows/compile-test-deploy.yml)

Batchpix is a multithreaded C++17 engine for batch image processing. Build a pipeline with visual controls in the React app or write it in JSON. Apply it to a batch of images and compare each result with its original. The same engine runs on the command line and in your browser through WebAssembly.

<p align="center">
  <img src="preview.png" alt="Batchpix image processing preview" width="100%">
</p>

> [!TIP]
> **[Try the Batchpix demo](https://snmanja.github.io/Batchpix/)**
>
> GitHub Pages hosts an **earlier, standalone version** of Batchpix. Try the built-in presets, edit a pipeline and download your results. Images stay in your browser. No account is required.
>
> The [React application](https://github.com/SNManja/Batchpix/tree/new-frontend) is under active development. It adds a visual pipeline editor, a searchable filter reference, Google sign-in and personal and community presets.

## Project versions

| | [Live demo](https://snmanja.github.io/Batchpix/) | [React app · new-frontend](https://github.com/SNManja/Batchpix/tree/new-frontend) |
|---|---|---|
| Status | Public, standalone snapshot | Active development |
| Interface | Vanilla JavaScript, Tailwind CSS | React 19, TypeScript, CSS, Vite |
| Pipeline editor | CodeMirror 6 | User friendly (visual, default) and Advanced (JSON with CodeMirror) |
| Processing | C++17, Emscripten, WebAssembly | C++17, Emscripten, WebAssembly |
| Accounts | No sign-in | Google OAuth and username onboarding |
| Presets | Built-in examples | Personal and community libraries with search, sorting, copying and owner-only deletion |
| API | None | Node.js, Fastify |
| Account and preset storage | No database | PostgreSQL, Knex.js |

The [Pages workflow](https://github.com/SNManja/Batchpix/blob/main/.github/workflows/pages.yml) builds the [standalone snapshot](https://github.com/SNManja/Batchpix/tree/f5e38f2) with updated Batchpix branding. It applies [demo/branding.patch](https://github.com/SNManja/Batchpix/blob/main/demo/branding.patch) from `main` to that snapshot. Neither local frontend reads this patch.

## Try a batch in the React app

[Run the React app locally](#react-application). It opens in **User friendly** mode. Start with the included images or choose **Upload**. To reproduce the four-tone portrait below, follow these steps.

1. Select `bnw` and click **+ Add filter** to convert the batch to grayscale.
2. Add `bayerDithering`. Set `depth` to **4** for four tones and `levels` to **3** for an 8 × 8 pattern. Leave `domain` on `clamp` and `perceptual` on.
3. Click **Process** and select a filename to compare the original and the result. **Download** saves the latest batch and any requested histograms as a ZIP. Download before running again to keep that version.

![A color capuchin portrait beside its four-tone Bayer result, with both filter cards visible in the React editor](docs/images/react-batch.png)

### Fine-tune the pipeline

| Action | In User friendly mode |
|---|---|
| Adjust a value | Drag a knob up or down, hold Shift for finer movement, or type a number. Hover over a parameter name for its description and default. |
| Restore defaults | Double-click a knob or press Home while it has focus. Use the reset arrow to restore the whole card. |
| Change the order | Drag the six-dot handle or focus it and press ↑ or ↓. Escape cancels a drag. |
| Repeat a step | Duplicate a card to add an independent copy immediately after it. Use **×** to remove a step. |

Open **?** to search the 15 filters by name or browse by category. The reference shows types, defaults and restrictions for 52 parameters. **Copy JSON** copies one step with its default parameters, ready to paste inside the `pipeline` array.

<details>
<summary>See the filter reference for blur</summary>

![Filter reference showing blur parameters, allowed border modes and the odd kernel size requirement](docs/images/filter-reference.png)

</details>

### Switch to Advanced

Both modes edit the same pipeline. Switch to **Advanced** to edit the JSON directly, set output options or request histograms. Switching back keeps these settings when you adjust a card. If the JSON is invalid, Advanced stays open so you can correct it.

For example, paste this complete document into Advanced to export grayscale PNGs with a `_mono` suffix.

```json
{
  "pipeline": [{ "filter": "bnw" }],
  "output_suffix": "_mono",
  "output_extension": "png"
}
```

- **Edit the batch.** Click **×** beside a filename to remove that image and its results, or **Clear** to start over. Files on your device stay untouched. If two uploads have the same filename, Batchpix keeps the first and reports the duplicate.
- **Choose the output format.** Set `output_extension` to `"auto"` to preserve each input format. Omit `output_suffix` to keep the original base name. When converting to one format, use distinct base names so the outputs have unique paths.
- **Work with PPM.** The React app processes binary PPM (P6) inputs and can export PPM files in the ZIP. Direct PPM previews are still pending. With the Advanced example above, processing `gato.ppm` produces a viewable `gato_mono.png`.

### Reuse a pipeline

Open **Presets → Community** to search by name or description and sort by date or name. **Copy JSON** sends the pipeline to your clipboard. **Apply** loads it into the editor so you can adjust the steps before running **Process**.

<details>
<summary>See the preset library with sample entries</summary>

![Community presets with geometric icons, author names, descriptions and actions to copy or apply a pipeline](docs/images/preset-library.png)

</details>

Sign in with Google to manage your published pipelines in **My presets**. Deleting one removes it from both libraries after confirmation. The pipeline currently open in your editor stays intact.

## Engine capabilities

Batchpix implements its filters and processing stages in C++17, without OpenCV. The native CLI and WebAssembly builds share the same processing code.

### Filter registry

In [`new-frontend`](https://github.com/SNManja/Batchpix/tree/new-frontend), the engine can describe the filters it runs. Each `FilterDescriptor` pairs a C++ function with its public name, category, description and typed parameters. The pipeline executor uses that descriptor to call the filter. The WebAssembly bridge can also export its metadata as JSON through `get_filter_registry_json()`.

Consider what happens when a pipeline requests `"filter": "blur"`.

1. **Registration.** The [blur descriptor](https://github.com/SNManja/Batchpix/blob/new-frontend/engine/src/registry/init_filter_registry.cpp#L45-L56) binds `blur` to `boxblurFilter`. It declares an odd integer `size` with a default of 3 and reuses the parameters shared by convolution filters.
2. **Execution.** The [pipeline executor](https://github.com/SNManja/Batchpix/blob/new-frontend/engine/src/cli/pipeline_via_JSON.cpp#L112-L128) looks up `blur` by name and calls its function with the current image, a destination buffer and a context containing the JSON step and original image.
3. **Visual controls.** React reads the [registry](https://github.com/SNManja/Batchpix/blob/new-frontend/frontend/src/filterRegistry.ts) once per engine instance. The filter reference and visual editor share the same metadata. For `blur`, the size knob moves between odd values and the border selector offers `clamp`, `wrap`, `mirror` and `constant`.

The [parameter system](https://github.com/SNManja/Batchpix/tree/new-frontend/engine/include/registry) uses `RestrictionTraits<T>` to select the restriction type for each `FilterParameter<T>` at compile time. It distinguishes strict constraints from suggested ranges and checks defaults when constructing parameters. Individual filters still handle incoming JSON values, so the executor does not enforce every declared restriction.

### Filter catalog

The development registry exposes 15 filters. Use these case-sensitive names in a JSON pipeline.

| Operation | Filter names | Controls and behavior |
|---|---|---|
| Convolution | `blur`, `sharpen`, `emboss`, `motionblur` | Box blur size, sharpening strength and shared convolution settings |
| Edge detection | `lofg`, `sobel` | Laplacian of Gaussian, Sobel or Scharr with `scharr: true` on `sobel` |
| Color | `invert`, `bnw`, `sepia`, `linearAdjustment` | Invert colors, convert to grayscale, apply sepia or adjust gain and offset |
| Thresholding | `threshold` | Compare luminance or its distance from a configurable center against a threshold |
| Geometry | `mirror` | Flip horizontally |
| Compositing | `alphaBlending` | Mix the current result with the original using independent RGB weights |
| Dithering | `FSDithering`, `bayerDithering` | Floyd–Steinberg error diffusion or ordered Bayer patterns |

Both dithering algorithms support adjustable quantization levels, perceptual processing and a choice of raw or clamped input. Floyd–Steinberg adds serpentine scanning, diffusion strength and noise controls. In `new-frontend`, Bayer accepts integer `levels` from 1 to 8. Each increment doubles the matrix width and height, quadrupling storage. The engine checks this bound before allocation, including for hand-written JSON.

### A pipeline in practice

This example for [pipeline.json](pipeline.json) softens each image while retaining some original detail. The first step applies a 9 × 9 box blur with mirrored borders. The second mixes 60% of the blurred result with 40% of the original in each channel. Both images must have the same dimensions.

```json
{
  "pipeline": [
    { "filter": "blur", "params": { "size": 9, "border": "mirror" } },
    { "filter": "alphaBlending", "params": { "alpha": [0.6, 0.6, 0.6] } }
  ],
  "output_suffix": "_soft",
  "output_extension": "png",
  "statistics": { "histograms": { "greyscale": true } }
}
```

For an input named `portrait.jpg`, the CLI writes `output/portrait_soft.png` and saves the grayscale histogram as JSON data and a PNG plot in `output/stats/`.

### Convolution and parallel processing

**Automatic kernel separation.** For kernels larger than 5 × 5, the engine checks for rank one when `splitKernelEnabled` is enabled. A separable kernel runs as a horizontal pass followed by a vertical pass. At stride 1, the 9 × 9 blur above takes 18 samples per pixel across both passes instead of 81. Other kernels use the full two-dimensional convolution.

**Sampling and borders.** Convolutions use centered padding to preserve image dimensions at stride 1. Increase `stride` to sample fewer positions, use `scale` and `offset` to adjust the response, and choose a border mode to control how the kernel samples beyond the image.

**Parallel execution.** The engine processes the batch one image at a time. Within an image, convolution and point filters divide rows among worker threads. The default worker count follows the hardware concurrency reported by the runtime.

### Color and precision

The engine loads 8-bit RGB inputs into floating-point channels using a gamma of 2.2 to approximate linear light. Keeping intermediate results in `image<float>` avoids rounding back to 8 bits after each filter. On export, the engine applies the inverse gamma, clamps the channels to `[0, 1]` and converts them to 8-bit values.

### Additional features

- **Batch output.** Process PNG, JPEG and PPM files. Preserve each input format or set `output_extension` for the entire batch. Use `output_suffix` to label a particular processing pass.
- **Histogram analysis.** Request grayscale, red, green, blue, intensity, value or chroma histograms. The engine exports 256-bin counts and plots for each selected histogram.
- **Progress and timing.** The CLI reports each file as it runs and prints the total elapsed time for the batch.

## Architecture

In the React application, images stay in the browser throughout processing. The server manages accounts and stores reusable pipeline definitions. Sharing a preset lets someone else apply your filters to their own images.

```mermaid
flowchart TB
    subgraph Browser
        UI["React + TypeScript"]
        Bridge["WebAssembly bridge"]
        Engine["C++ processing engine"]
        FS[("MEMFS")]
        UI <-->|Filter metadata, pipeline JSON and callbacks| Bridge
        Bridge <-->|Batch call and return| Engine
        UI <-->|Originals and previews| FS
        Bridge -->|Write pipeline.json| FS
        Engine <-->|Read inputs and write results| FS
    end
    subgraph Server
        API["Fastify API"] <-->|Knex.js| DB[("PostgreSQL")]
    end
    UI <-->|Accounts and presets| API
    API <-->|Token exchange| Google["Google OAuth"]
```

## How it works

### Image processing in the browser

React and the C++ engine share Emscripten’s in-memory filesystem (MEMFS). The bridge receives the pipeline as JSON. The images travel through MEMFS, and the completion callback tells React when to read the results.

```mermaid
sequenceDiagram
    participant UI as React
    participant FS as MEMFS
    participant B as WebAssembly bridge
    participant C as C++ engine
    UI->>FS: Write input files to /pics
    UI->>B: run_pipeline(json)
    B->>FS: Write /pipeline.json
    B->>C: Run batchPipelineViaJson on a worker thread
    C->>FS: Read /pipeline.json and inputs from /pics
    C->>FS: Write results to /output
    C-->>B: Return from batchPipelineViaJson
    B-->>UI: window.onEngineFinished() on the main thread
    UI->>FS: Read processed files from /output
    FS-->>UI: Image bytes
```

On completion, React checks which outputs exist and creates preview URLs for PNG and JPEG files. For PPM outputs, the viewer points to the ZIP download. If the bridge cannot write the pipeline file or catches an exception, it calls `window.onEngineError(message)` on the main thread.

Follow the code on `new-frontend` in the [React controller](https://github.com/SNManja/Batchpix/blob/new-frontend/frontend/src/hooks/useEngineController.ts), [MEMFS accessor](https://github.com/SNManja/Batchpix/blob/new-frontend/frontend/src/memfs/MemfsAccessor.ts), [WebAssembly bridge](https://github.com/SNManja/Batchpix/blob/new-frontend/engine/wasm/wasm_bridge.cpp) and [C++ batch pipeline](https://github.com/SNManja/Batchpix/blob/new-frontend/engine/src/cli/pipeline_via_JSON.cpp).

### Accounts and presets

Google sign-in uses browser redirects. Fastify exchanges the authorization code with Google, verifies the ID token and sets a session cookie. The React app uses the API to load the signed-in user's profile and browse presets.

```mermaid
sequenceDiagram
    participant UI as Browser
    participant API as Fastify
    participant G as Google OAuth
    participant DB as PostgreSQL via Knex
    UI->>API: GET /api/auth/google/start
    API-->>UI: Redirect to Google
    UI->>G: Request authorization
    G-->>UI: Redirect to callback with code and state
    UI->>API: GET /api/auth/google/callback
    API->>G: Exchange authorization code
    G-->>API: Tokens
    API->>DB: Resolve user and store session
    API-->>UI: Set session cookie and redirect to app
    UI->>API: GET /api/userPresets with session cookie
    API->>DB: Check session and query personal presets
    DB-->>API: Presets and count
    API-->>UI: Presets and pagination
```

Fastify checks session expiry and revocation on private routes. A preset can only be deleted when its author matches the signed-in user. The [architecture guide](https://github.com/SNManja/Batchpix/blob/new-frontend/ARCHITECTURE.md) covers session handling, the SVG icons generated from preset IDs and how the browser manages batch files.

See the [React API clients](https://github.com/SNManja/Batchpix/tree/new-frontend/frontend/src/api), [Fastify controllers](https://github.com/SNManja/Batchpix/tree/new-frontend/backend/src/controllers), [OAuth service](https://github.com/SNManja/Batchpix/blob/new-frontend/backend/src/services/auth.services.js) and [database queries](https://github.com/SNManja/Batchpix/tree/new-frontend/backend/src/repos).

## Run locally

The instructions below use [`new-frontend`](https://github.com/SNManja/Batchpix/tree/new-frontend), which contains the React app and the reorganized [C++ engine](https://github.com/SNManja/Batchpix/tree/new-frontend/engine). The default `main` branch still has the earlier source layout. Run all commands from the repository root after cloning.

### Native CLI

Install a C++17 compiler, CMake 3.20 or newer, Make and Git. Clone the repository with its Catch2 submodule.

```sh
git clone --branch new-frontend --recurse-submodules https://github.com/SNManja/Batchpix.git
cd Batchpix
make build
```

For an existing checkout, switch to `new-frontend` and run `git submodule update --init --recursive` before building.

Put your input images in `pics/` and edit [pipeline.json](pipeline.json). From the repository root, create `output/` with `mkdir -p output`, then run `./build/imgengine` or `make run`. Results go to `output/`.

| Command | Purpose |
|---|---|
| `./build/imgengine --help` | Show CLI options and the JSON format |
| `./build/imgengine --list` | List filters, parameters and descriptions |
| `./build/imgengine --histograms` | List supported histograms |
| `make test` | Build and run the Catch2 suite through CTest |

### React application

Use the `new-frontend` branch for these commands. You need Node.js 22.12 or newer, npm and Docker with Compose. The branch includes the compiled WebAssembly files, so you can start React without building the native CLI, installing Emscripten or running the classic frontend.

```sh
git switch new-frontend
npm ci --prefix frontend
npm run dev
```

Docker Compose starts PostgreSQL and Fastify. Vite opens [the React app](http://localhost:5173) and forwards `/api` requests to Fastify on port 5500. Check [API health](http://localhost:5173/api/health) and [database health](http://localhost:5173/api/db-health) through Vite.

**Optional Google sign-in.** Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REDIRECT_URI` in `backend/.env` using [the environment example](https://github.com/SNManja/Batchpix/blob/new-frontend/backend/env-example). Register `http://localhost:5500/api/auth/google/callback` as the local redirect URI and restart the services. Without these settings, Google sign-in is disabled.

Stop Vite with Ctrl+C, then run `npm run dev:down` to stop the containers and retain the database volume.

### Web directories on `new-frontend`

| Directory | Purpose |
|---|---|
| [frontend/](https://github.com/SNManja/Batchpix/tree/new-frontend/frontend) | React app, Vite configuration and the compiled engine in `frontend/wasm/`. The root `npm run dev` script starts this app. |
| [legacy-frontend/](https://github.com/SNManja/Batchpix/tree/new-frontend/legacy-frontend) | Classic JavaScript interface packaged by `make dist`. |
| [backend/](https://github.com/SNManja/Batchpix/tree/new-frontend/backend) | Fastify API, PostgreSQL migrations and Docker Compose configuration. |
| [engine/wasm/](https://github.com/SNManja/Batchpix/tree/new-frontend/engine/wasm) | C++ bridge and Emscripten build rules shared by both web interfaces. |

For a static React preview, follow the [frontend build instructions](https://github.com/SNManja/Batchpix/blob/new-frontend/frontend/README.md#build-and-preview). Run `npm run build --prefix frontend` to bundle React and copy the engine files to `frontend/dist/wasm/`. Serve the build with `npm run preview --prefix frontend`. Use `npm run dev` for the local API and database.

### Engine layout on `new-frontend`

The root Makefile keeps the same commands for native and browser builds. Both targets share `engine/src/` and `engine/include/`.

| Command | Build configuration | Output |
|---|---|---|
| `make build` | The root CMake project loads [engine/CMakeLists.txt](https://github.com/SNManja/Batchpix/blob/new-frontend/engine/CMakeLists.txt) and links the core with `engine/src/main.cpp`. | `build/imgengine` and `build/imgengine_tests` |
| `make test` | Catch2 runs cases in `engine/tests/` against images from `pics/`. | `build/test_output/` |
| `make wasm` | [Emscripten rules](https://github.com/SNManja/Batchpix/blob/new-frontend/engine/wasm/build.mk) compile the core with `engine/wasm/wasm_bridge.cpp` and preload the images and presets from `assets/`. | `build/web/` |
| `make dist` | Packages the WebAssembly build with the classic UI from `legacy-frontend/`. Run `npm ci` at the root first for Tailwind. | `backend/dist/` |

For a CLI-only build without Catch2, run `cmake -S engine -B build/cli -DBUILD_TESTING=OFF` followed by `cmake --build build/cli`. The executable is `build/cli/imgengine`.

### Rebuild WebAssembly

React loads its own copy of the engine from `frontend/wasm/`. After changing C++ code or bundled assets, activate Emscripten (tested with 4.0.23), rebuild and copy all three files together. Reload the app to pick up the new module.

```sh
make wasm
cp build/web/engine.js build/web/engine.wasm build/web/engine.data frontend/wasm/
```

## Dependencies and testing

- **Engine I/O** — nlohmann/json parses pipeline definitions. stb_image and stb_image_write handle PNG and JPEG files.
- **Browser tools** — CodeMirror provides JSON editing and JSZip packages batch downloads.
- **Backend** — Fastify serves the API. Knex.js manages PostgreSQL queries and migrations.
- **CI** — GitHub Actions builds the native and WebAssembly targets and runs the native Catch2 suite. A separate workflow publishes the standalone demo.

On `new-frontend`, run `npm ci --prefix backend` and `npm test --prefix backend` to check authentication logging. To include session, account and preset ownership tests, set `BATCHPIX_TEST_DATABASE_URL` to an isolated PostgreSQL 16 database before running the tests. The suite creates and removes a temporary schema.

## Roadmap

### Web application

- [x] Build and reorder filter pipelines visually, duplicate steps and reset their parameters.
- [x] Switch between visual and JSON editing and browse the C++ filter registry.
- [ ] Add a reference for the full pipeline JSON schema.
- [x] Add Google sign-in and username setup.
- [x] Add search, sorting and pagination for presets.
- [ ] Finish the React migration and verify preset publishing end to end.
- [ ] Deploy the full application with its API and database.
- [x] Match previews to custom output suffixes and extensions.
- [x] Remove individual images and keep ZIP downloads limited to the current batch.
- [x] Let authors delete their own presets.
- [ ] Preview PPM files directly and validate P6 inputs.
- [ ] Investigate JPEG examples that fail to load.
- [ ] Add batch size limits based on available browser memory.

### Engine

- [x] Bound Bayer matrix allocation in the React branch.
- [ ] Validate incoming parameters consistently against the registry.
- [ ] Document filter parameters, useful ranges, Sobel settings and histogram interpretation.
- [ ] Add 16-bit PNG and HDR support.
- [ ] Profile bottlenecks, reuse worker threads and evaluate tiled processing for cache locality.
- [ ] Evaluate compile-time specialization of convolution filters.
- [ ] Add convolution dilation and valid padding. Evaluate alignment for even-sized kernels.
- [ ] Extend filter parameters and add a median filter, white balance, gain, gamma, normalization and clamping controls.
- [ ] Test and register the experimental 1D lookup table filter and explore gradient generation and 3D lookup tables.
- [ ] Include the filter sequence and parameter values alongside exported histogram data.
- [ ] Accept pipelines through standard input for use with Unix pipes.
- [ ] Explore computer vision applications.
