# <img src="docs/images/batchpix-logo.svg" alt="" width="36" height="36" align="absmiddle"> Batchpix [![Batchpix CI](https://github.com/SNManja/Batchpix/actions/workflows/compile-test-deploy.yml/badge.svg?branch=main)](https://github.com/SNManja/Batchpix/actions/workflows/compile-test-deploy.yml)

**Batchpix is a browser-based batch image editor.** Try a filter on one photo, then apply the same pipeline to an entire folder. Combine 28 filters in the visual editor or edit the JSON directly. Convert JPEG, PNG, WebP, BMP, TGA, binary PGM and PPM images, [inspect the results with interactive histograms](#image-analysis), export a ZIP or write results straight to a folder you choose.

The multithreaded C++17 engine runs locally through WebAssembly. Your photos stay on your device. The full app adds Google sign-in, [customizable pixel creatures](#pixel-creatures) and community presets. Sharing a preset publishes the filter settings while keeping your images private.

All rights reserved. See [LICENSE](LICENSE) for the terms governing the source code and hosted application.

<p align="center">
  <a href="https://snmanja.github.io/Batchpix/"><strong>Live demo</strong></a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#features">Features</a> ·
  <a href="#performance">Performance</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#development">Development</a> ·
  <a href="#roadmap">Roadmap</a>
</p>

<details>
<summary>Full table of contents</summary>

- **[Getting started](#getting-started)**<br>
  [Browser requirements](#browser-requirements) · [Processing your first batch](#processing-your-first-batch) · [Preview and Process](#preview-and-process) · [Local folder](#local-folder) · [Download and export](#download-and-export) · [Resume a workspace](#resume-a-workspace) · [Fine-tuning the pipeline](#fine-tuning-the-pipeline) · [Output settings](#output-settings) · [JSON editor](#json-editor) · [Presets](#presets)
- **[Features](#features)**<br>
  [Pixel Creatures](#pixel-creatures) · [Batch format conversion](#batch-format-conversion) · [Filter catalog](#filter-catalog) · [Filter registry](#filter-registry) · [A pipeline in practice](#a-pipeline-in-practice) · [Image analysis](#image-analysis) · [Convolution and parallel processing](#convolution-and-parallel-processing) · [Color and precision](#color-and-precision) · [Additional features](#additional-features)
- **[Performance](#performance)**<br>
  [Memory management](#memory-management) · [Automatic processing](#automatic-batch-processing-benchmarks) · [ZIP export speed](#zip-export-speed) · [Export memory](#export-memory)
- **[Architecture](#architecture)**<br>
  [Image processing in the browser](#image-processing-in-the-browser) · [Storage and previews](#storage-and-previews) · [Streaming export](#streaming-export) · [Accounts and presets](#accounts-and-presets)
- **[Development](#development)**<br>
  [React application](#react-application) · [Native CLI](#native-cli) · [Web directories](#web-directories) · [Engine layout](#engine-layout) · [Rebuilding WebAssembly](#rebuilding-webassembly) · [Demo builds and deployment](#demo-builds-and-deployment) · [Dependencies and testing](#dependencies-and-testing)
- **[Roadmap](#roadmap)**<br>
  [Web application](#web-application) · [Memory management and export](#memory-management-and-export) · [Engine](#engine)

</details>

<p align="center">
  <img src="preview.png" alt="Batchpix compares the original color PNG of a capuchin with a temporary grayscale JPG preview" width="100%">
</p>

> [!TIP]
> **[Try the Batchpix demo](https://snmanja.github.io/Batchpix/)**
>
> To reproduce the preview above, upload [`capuchin.png`](assets/exportedPics/capuchin.png), add **Black & White**, choose `.jpg` under **Output format** and click **Preview**.
>
> GitHub Pages hosts the standalone React demo. Try the visual editor, switch to JSON, apply a built-in preset and download your results. Images stay in your browser. No account is required.

## Getting started

The [live demo](https://snmanja.github.io/Batchpix/) and the full application share the same React editor and WebAssembly engine. The hosted demo follows the latest successful deployment from `main`. Run the demo locally to try changes on a feature branch.

| | Standalone demo | Full application |
|---|---|---|
| Start locally | `npm run demo` | `npm run dev` |
| Visual editor, JSON and batch processing | Yes | Yes |
| Single-image preview and automatic batch processing | Yes | Yes |
| Local workspace recovery | With browser storage and file permissions | With browser storage and file permissions |
| ZIP export | Requires a file save picker | Requires a file save picker |
| Local folder and folder export | Requires a directory picker | Requires a directory picker |
| PNG, JPEG, WebP, BMP, TGA, binary PGM (P5) and PPM (P6) previews | Yes | Yes |
| Built-in presets | 8 | 8 |
| Google sign-in, personal and community presets | Unavailable | Available with the API |
| Local requirements | Node.js 22.12+ and npm | Node.js 22.12+, npm and Docker Compose |

To try the demo locally, run these commands from a terminal.

```sh
git clone https://github.com/SNManja/Batchpix.git
cd Batchpix
npm ci --prefix frontend
npm run demo
```

For accounts and shared presets, follow the [full application setup](#react-application). For command-line processing, see the [native CLI](#native-cli).

### Browser requirements

Open Batchpix over HTTPS or localhost. The [startup checks](frontend/src/compatibility.ts) verify cross-origin isolation, WebAssembly with shared memory, workers, Web Locks and writable private storage (OPFS). File pickers depend on your browser. Check **Download** before processing a large batch. ZIP export requires `showSaveFilePicker`. Both Local folder and folder export require `showDirectoryPicker`.

### Processing your first batch

1. Open the [demo](https://snmanja.github.io/Batchpix/) or [run the app locally](#react-application). A new workspace starts empty. In **Upload files**, click **Choose images** or drop files into the empty area. Try [capuchin.png](assets/exportedPics/capuchin.png) with a few of your own photos.
2. In **Friendly**, select **Black & White** and click **+ Add filter**. Click **Preview** to check the selected photo.
3. Add **Posterize** and choose **Bayer** under **Dithering**. Set `depth` to **4** for four tones and `levels` to **3** for an 8 × 8 pattern. Leave `domain` on `clamp` and `perceptual` on.
4. Choose `.ppm` under **Output format** and click **Process**. Compare **Original** and **Processed**, then [download the batch](#download-and-export).

![Batchpix showing a four-tone PPM result alongside the original capuchin photo and the two filter steps](docs/images/react-batch.png)

The first image is selected automatically. Use **←** and **→** on desktop or swipe on mobile. Click an image or focus it and press **Enter** to enlarge it. Navigation also works in fullscreen. Press **Escape** to return. On mobile, **Pipeline** opens the editor and **Images** returns to the viewer.

### Preview and Process

| Action | When it runs | What it changes |
|---|---|---|
| **Preview** | Click the button | Shows a temporary result for the selected original. |
| **Live Preview** | Edit the pipeline or switch photos | Refreshes the temporary preview for the current photo. |
| **Process** | Click the button | Processes every image and saves the batch results. |
| **Auto Process** | Edit the pipeline | Runs the whole batch. Switching photos alone never starts a batch. |

The selector chooses between **Live Preview** for a temporary result on the selected image and **Auto Process** for results across the entire batch. The switch turns the selected automatic action on or off. New workspaces start with **Live Preview** selected and automation off. Both automatic modes wait 350 ms after the last change. Hover over a control or focus it with the keyboard for details.

A preview is excluded from downloads and never writes to your output folder. Choose **×**, change photos or start **Process** to discard it. If you already processed the photo, dismissing the preview reveals the previous result. Reopening a workspace does not start processing.

### Local folder

Use the arrow beside **Upload** to choose **Local folder**. Select separate **Input folder** and **Output folder** directories, choose an existing-file policy and click **Confirm**. Switching sources clears the batch and keeps your pipeline. Drag and drop is available only in **Upload files**.

With **Include subfolders**, keep the output outside the input tree. Batchpix combines the results in one directory and numbers duplicate base names. **Refresh** scans the input again, including photos you previously removed from the batch.

| Existing files | Behavior |
|---|---|
| **Ask before overwriting** | Review conflicts and choose whether to replace or keep both. You can apply the choice to the rest of the run. |
| **Overwrite output** | Replace matching files, including files that were already in the output directory. |
| **Keep both (numbered copies)** | Keep existing files and assign a free name such as `bridge (1).png`. |

> [!WARNING]
> In **Local folder**, **Process** and **Auto Process** write directly to disk, including statistics under `stats/`. With **Auto Process** and **Overwrite output**, editing a filter can replace files. **Cancel** stops further work. Files already written stay on disk.

### Download and export

In **Upload files**, results stay in temporary browser storage until you export them. **Cancel** during processing or a failed batch restores the previous completed batch. Download results before closing or reloading the tab.

<p align="center">
  <img src="docs/images/download.png" alt="Download results as one ZIP or as files in a folder" width="360">
</p>

- **Download → .zip** streams the latest results and requested statistics to a file you choose.
- **Download → Folder** copies the completed batch to a directory once. For direct writes on every run, use [Local folder](#local-folder).

Folder export offers **Replace all**, **Skip existing**, **Ask for each file** and **Cancel**. Individual review also offers **Keep both**. Cancelling during review leaves the folder untouched. After writing starts, completed files remain on disk. Both export methods keep the batch available in the tab.

### Resume a workspace

Batchpix saves the editor, automation settings, selected photo and file references in IndexedDB. The workspace belongs to the browser profile and site. It is shared across sign-ins on that profile. The hosted demo and localhost have separate workspaces.

| Source | What comes back after a reload |
|---|---|
| **Upload files** | Originals in their previous order when the browser supplied reusable file handles. Reselect files if the picker or drag and drop supplied only temporary access. Processed outputs and previews expire. |
| **Local folder** | The connected directories, subfolder and overwrite settings, retained photos and available results from the output folder. |

The workspace stores references to your originals without copying image data. Reloading never runs the pipeline. If a file was moved, deleted or lost permission, Batchpix opens the available files and shows up to three missing names plus the remaining count.

Use **Reconnect** when offered to renew access. In **Upload files**, you can also select missing originals again. **Clear** forgets the batch and keeps the pipeline. Removing an image or disconnecting a folder leaves files on your device untouched.

Only one tab autosaves. Additional tabs open empty in **Temporary session** mode. **Enable autosave** gives you two choices.

- **Restore saved workspace** replaces the temporary tab’s work with the last saved session.
- **Save this session** replaces the saved workspace with the current tab’s work.

The previous tab keeps its work and becomes temporary. Closing the saving tab does not automatically promote another tab. Each tab can still write to local folders according to its own overwrite policy.

### Fine-tuning the pipeline

| Action | In Friendly mode |
|---|---|
| Adjust a value | Drag a knob up or down, hold Shift for finer movement, or type a number. Hover over a parameter name for its description and default. |
| Choose colors | Click a Duotone swatch or enter a HEX value. **Swap colors** exchanges shadows and highlights. |
| Position an effect | Drag the center point in Vignette or Chromatic Aberration, or type X and Y. The batch shares the same relative position. |
| Repeat a noise pattern | Choose **Fixed** and enter a seed or roll the die. **Random** picks a new pattern per run. |
| Adjust convolution settings | Expand **Advanced settings** for stride, scale, offset, border and kernel splitting. The badge counts changed settings. Use the section arrow to reset just those fields. |
| Choose a Threshold mode | **Absolute** tests brightness. **Magnitude** also shows the center control. Expand **Output range** to set the two output values. Only the active mode is saved. |
| Restore defaults | Double-click a knob or center pad, or press Home while it has focus. The reset arrow in the card header restores the entire step. |
| Change the order | Drag the six-dot handle or focus it and press ↑ or ↓. Escape cancels a drag. |
| Repeat a step | Duplicate a card to add an independent copy immediately after it. Use **×** to remove a step. |

Click the book icon (**Help**) next to **JSON** to search the 28 filters by display name or JSON identifier, or browse by category. The reference shows types, defaults and restrictions for 99 top-level parameters and their nested controls. **Copy JSON** copies one step with its default parameters, ready to paste inside the `pipeline` array.

<details>
<summary>See the filter reference for Box Blur</summary>

![Filter reference showing blur parameters, allowed border modes and the odd kernel size requirement](docs/images/filter-reference.png)

</details>

### Output settings

In **Friendly**, click **Config** to switch from the filter list to file naming and [image analysis](#image-analysis). Click **Pipeline** to return to the filters. **Output format** stays visible in both sections.

Enter a **Prefix** and **Suffix** to name every result in the batch. For example, `web_` and `_soft` turn `photo.jpg` into `web_photo_soft.jpg` with **Auto**, or `web_photo_soft.png` with **.png**. The example updates as you type. The same values appear in JSON as `output_prefix` and `output_suffix`.

### JSON editor

Both modes edit the same pipeline. Open **Config** in Friendly to set file names and select histograms. Switch to **JSON** to edit the document directly. Switching back keeps these settings when you adjust a card. If the JSON is invalid, the editor stays open so you can correct it.

For example, paste this complete document into the JSON editor to export grayscale PNGs with a `_mono` suffix.

```json
{
  "pipeline": [{ "filter": "bnw" }],
  "output_suffix": "_mono",
  "output_extension": "png"
}
```

- **Edit the batch.** Click **×** beside a filename to remove that image from the batch or **Clear** to start over. Neither action deletes originals or results already written to a local folder. If two uploads have the same filename, Batchpix keeps the first and reports the duplicate.
- **Choose the output format.** With filters, set `output_extension` to `"auto"` to preserve each input format. When converting to one format, use distinct base names so the outputs have unique paths.
- **Work with PPM.** The browser previews binary PPM (P6) originals and results. Invalid PPM uploads are skipped with a warning. Only PPM previews are limited to 2048 pixels on the longest side. This limit does not affect processing or ZIP downloads.

### Presets

Search **Retro Console** in **Presets → Built-in** to try Game Boy Original (Pocket Green), Virtual Red or Arcade CRT. Edit each step in Friendly. Pixelate sets the block size, [Gradient Map](docs/filters/README.md#gradient-map--gradientmap) maps brightness to movable color stops, and [Palette Mapping](docs/filters/README.md#palette-mapping--palettemapping) matches pixels to your own colors or an editable starter palette. Virtual Red and Arcade CRT finish with CRT Screen.

Open **Presets → Built-in** to browse the 16 examples included in the demo and the full app. In the full app, **Community** also lets you search published presets by name or description and sort by date, name or **Most liked**. Community opens with **Most liked** over the **Last 7 days**. Choose a time period to rank presets by likes received during that period. The heart shows the all-time total. **Copy JSON** sends the pipeline to your clipboard. **Apply** loads it into the editor so you can adjust the steps before running **Process**.

**Cinematic teal & orange** adds cool shadows and warm highlights. **Document scan** produces black text on white paper, with an adjustable threshold.

<details>
<summary>See the built-in preset library</summary>

![Built-in presets with filter descriptions and buttons to copy JSON or apply a pipeline](docs/images/preset-library.png)

</details>

Sign in with Google to like published presets and find them in **Liked**, newest likes first. Click the heart again to remove a like. Manage your published pipelines in **My presets**. Deleting one removes it from all libraries after confirmation. The pipeline currently open in your editor stays intact.

## Features

Batchpix implements its filters and processing stages in C++17, without OpenCV. The native CLI and WebAssembly builds share the same processing code.

### Pixel Creatures

Give your presets a familiar face. In the **full app**, choose **Customize** when you first sign in, or open your account menu and select **Edit avatar**. Your creature appears in the header and next to your community presets.

<p align="center">
  <img src="docs/images/pixel-creatures.png" width="840" alt="Batchpix avatar editor showing a turquoise gecko in a cowboy hat at sunset, with 21 creature thumbnails and RGB color controls">
</p>

Start with **Shuffle** or build a creature from scratch. Try the gecko above with **Side-eye** and **Smirk** under **Face**, **Cowboy hat** under **Extras**, and **Sunset** under **Scene**. Set the body to `#59DABE` and add freckles under **Style**.

Switch between the 21 species to see the same expression, accessories and colors on each one. Pick a solid background or one of 27 scenes. Check the small **Profile preview** before saving to see how your creature will look beside your username.

### Batch format conversion

Convert a mixed batch of PNG, JPEG, WebP, BMP, TGA, binary PGM (P5) and PPM (P6) images **with or without filters**. For example, choosing PNG converts `mountain.jpg` and `gato.ppm` to `mountain.png` and `gato.png` in one run.

**Friendly**

1. Load your images and leave the filter list empty.
2. Choose `.png`, `.jpg`, `.jpeg`, `.jpe`, `.jfif`, `.webp`, `.bmp`, `.tga`, `.pgm` or `.ppm` under **Output format**.
3. Click **Process**. In **Upload files**, choose a [download method](#download-and-export). In **Local folder**, open the output directory to see the results.

**JSON and CLI**

Paste this example into **JSON** or save it as `pipeline.json` for the [native CLI](#native-cli).

```json
{
  "pipeline": [],
  "output_extension": "png"
}
```

An empty `pipeline` requires an explicit `output_extension` of `png`, `jpg`, `jpeg`, `jpe`, `jfif`, `webp`, `bmp`, `tga`, `pgm` or `ppm`, without a leading dot. With one or more filters, you can also use `auto` or omit `output_extension` to keep each image’s original format.

> [!NOTE]
> If **Output format** is locked to **Auto**, check for files such as `photo.jpg` and `photo.png`. Converting both to PNG would produce two files named `photo.png`. Remove one or give it a different base name before uploading it again. The CLI and JSON editor also reject conversions that would overwrite another result.

### Filter catalog

[Open the practical filter guide](docs/filters/README.md) for runnable examples, shared controls, border diagrams, Sobel and Scharr settings, and the difference between color depth and Bayer pattern size.

Older saved pipelines containing `alphaBlending` will fail validation. Remove that step and adjust the preceding effect before processing or publishing.

Friendly and Help group the 28 filters by visual effect. Use the case-sensitive IDs below in JSON pipelines and the CLI. Help accepts either name in search.

| Category | Display names | JSON IDs in the same order |
|---|---|---|
| Color & Tone | Black & White, Gamma, Invert, Linear Adjustment, Saturation, Sepia, White Balance | `bnw`, `gamma`, `invert`, `linearAdjustment`, `saturation`, `sepia`, `whiteBalance` |
| Blur & Sharpen | Box Blur, Gaussian Blur, Median, Motion Blur, Sharpen, Unsharp Mask | `blur`, `gaussianBlur`, `median`, `motionblur`, `sharpen`, `unsharpMask` |
| Edge Detection | Laplacian of Gaussian, Sobel | `lofg`, `sobel` |
| Quantization | Palette Mapping, Posterize, Threshold | `paletteMapping`, `posterize`, `threshold` |
| Artistic Effects | Bloom, Chromatic Aberration, Duotone, Emboss, Film Grain, Gradient Map, Pixelate, Vignette, CRT Screen | `bloom`, `chromaticAberration`, `duotone`, `emboss`, `filmGrain`, `gradientMap`, `pixelate`, `vignette`, `crt` |
| Transform | Flip (horizontal or vertical) | `mirror` |

Enable `scharr: true` on `sobel` for the Scharr operator. Threshold compares brightness or its distance from a configurable center against a cutoff.

Choose None, Bayer, Halftone, Floyd-Steinberg or Atkinson inside Posterize, Threshold, Palette Mapping or Gradient Map (Nearest). Posterize offers uniform or custom levels and optional perceptual encoding. Atkinson and Floyd–Steinberg add serpentine scanning, diffusion strength and optional seeded noise. With noise enabled, set `seed` to a positive integer for repeatable results or leave it at 0 for fresh noise. Bayer accepts integer `levels` from 1 to 8. Each increment doubles the matrix width and height, quadrupling storage. The engine checks this bound before allocation, including for hand-written JSON.

### Filter registry

[Read the registry guide](engine/src/registry/REGISTRY.md) to follow one filter from its C++ definition to the editor, validation and image processing.

The C++ registry defines **which filters can run, which inputs they accept and how the editor presents them**. Each `FilterDescriptor` pairs a function with its public name, category, description and typed parameters.

Consider a pipeline that requests `blur` with `size: 3`.

1. **Registration.** The [blur descriptor](engine/src/registry/registrations/blur.cpp) binds `blur` to `boxblurFilter`. Its [size parameter](engine/src/registry/parameters/convolution.cpp) declares an odd integer from 1 through 255, with a default of 3.
2. **Validation.** Before opening images, [PipelineValidator](engine/src/validation/pipeline_validator.cpp) checks every step against the registry once per batch. A size of 3 passes. A size of 4 stops the batch and identifies the step and parameter. For older saved steps with size 10, use 11 to preserve the previous result.
3. **Execution.** [Pipeline](engine/src/pipeline/pipeline.cpp) validates the document at construction and resolves the filter functions once. Each image runs through those functions in order. Filters read the supplied values or registered defaults without repeating the parameter checks.
4. **Visual controls.** The WASM bridge exports the catalog through `get_filter_registry_json()`. [Friendly and Help](frontend/src/filterRegistry.ts) read the same defaults and restrictions. Friendly uses them to build an odd-number dial for size and a selector for border strategies.

Duotone declares `UIHint::Color` so [Friendly](frontend/src/components/Pipeline/FriendlyEditor/ParameterControl.tsx) shows a color picker for each RGB triplet.

The same [optional metadata](engine/src/registry/REGISTRY.md#presentation-hints) drives White Balance gradients, seed controls and the two-axis center pad. Pipelines and presets store only the values. For example, dragging the pad to the upper right saves `"center": [1, 0]`.

![Friendly controls for Duotone colors, White Balance gradients, a fixed Film Grain seed and the Chromatic Aberration center pad](docs/images/registry-controls.png)

**Process and the CLI** reject unknown filters, invalid types and strict rule violations. They warn about unknown parameter names and values outside suggested ranges. A rejected batch leaves previous results intact.

**Publish** runs the same C++ validator in Node before saving a preset. It requires at least one filter and rejects unknown keys inside `params`. Suggested ranges still produce warnings. The server validates the submitted steps independently of the browser.

### A pipeline in practice

This example for [pipeline.json](pipeline.json) applies a 9 × 9 box blur with mirrored borders, then adds a warm sepia tone at 60% intensity.

```json
{
  "pipeline": [
    { "filter": "blur", "params": { "size": 9, "border": "mirror" } },
    { "filter": "sepia", "params": { "amount": 0.6 } }
  ],
  "output_suffix": "_soft",
  "output_extension": "png",
  "statistics": { "histograms": { "greyscale": true } }
}
```

For an input named `portrait.jpg`, the CLI writes `output/portrait_soft.png` and saves the grayscale histogram as JSON data and a PNG plot in `output/stats/`.

### Image analysis

Open **Analysis** below the viewer to inspect the processed photo. Switch photos to compare results while keeping the same channel selected. Expand **More metrics** to scroll through the numbers while the histogram stays in view.

![Batchpix showing the original bridge photo, the inverted result, an RGB histogram and grayscale metrics](docs/images/analysis.png)

**Try the example above**

1. Upload [bridge.png](assets/exportedPics/bridge.png) and add **Invert** in **Friendly**.
2. Open **Config**. Enable **Histograms** and select **Red**, **Green** and **Blue** for the RGB overlay. Enable **Descriptive metrics** and select **Greyscale**.
3. Click **Process**, then open **Analysis**. Temporary previews skip statistics.

Both options are independent and off by default in a new document. You can request a chart, a numeric summary or both.

| To check | What to look for |
| --- | --- |
| Shadows and highlights | The horizontal axis runs from 0 on the left to 255 on the right. Taller bars mean more pixels at that level. A spike at either end can indicate lost detail. |
| Individual colors | Toggle **R**, **G** or **B** in the overlay, or choose a single channel. Hover over a level or focus the plot and use the arrow keys to read the pixel count and percentage. |
| A chart dominated by one peak | **Log** makes smaller bars easier to see. **Linear** shows heights proportional to pixel counts. Changing the scale leaves the data unchanged. |
| Brightness and contrast | In **Greyscale**, the median gives the middle brightness. A higher standard deviation means the tones are more spread out. |

The engine measures processed pixels before export gamma and compression. It counts all requested channels in one pass, then computes the summaries from those counts. The web app draws only the selected image’s chart when you open the panel.

**Transparency in Analysis**

After enabling either statistics option, choose **Config → Statistics → Transparency** and process again. The choice applies to all color channels, including Greyscale. Results record the mode in `alpha_mode`.

| `statistics.alpha_mode` | Contribution of a pixel with 25% opacity |
|---|---|
| `weighted` (default) | 0.25 at its own color level |
| `visible` | 1 at its own color level. Fully transparent pixels contribute zero. |
| `raw` | 1 at its own color level, even for hidden RGB at zero opacity |
| `composite` | 1 at the color obtained over **Background color** in linear light |

Select **Alpha** for the unweighted opacity distribution before compositing. Its 256 levels run from transparent (0) to opaque (255). Alpha metrics also report counts of transparent, semitransparent and opaque pixels and the mean coverage as a percentage. The JSON stores coverage from 0 to 1. These four values use the original float opacity before rounding to histogram levels. When no color has positive weight, color histograms are empty distributions and requested color summaries are `null`.

**Exported data**

The web app saves one JSON file per analyzed image in `stats/` in the ZIP or output folder. The file includes 256 frequencies for each requested histogram and a `descriptive` section for any requested summaries. The native CLI also writes a PNG plot per requested histogram.

With **Auto**, `photo.jpg` and `photo.png` can share a batch. Their statistics are saved as `stats/photo.jpg_stats.json` and `stats/photo.png_stats.json`.

<details>
<summary>JSON example and metric definitions</summary>

Paste this document into **JSON** to request RGB histograms and a grayscale summary with custom percentiles.

```json
{
  "pipeline": [{ "filter": "invert" }],
  "output_extension": "auto",
  "statistics": {
    "histograms": { "redChannel": true, "greenChannel": true, "blueChannel": true },
    "descriptive": { "channels": ["greyscale"], "percentiles": [5, 50, 95] }
  }
}
```

Omitting `percentiles` uses 1, 5, 25, 75, 95 and 99. Use an empty array for no extra percentiles. Each channel includes the mean, median, lowest mode in a tie, minimum, maximum, range, population variance and standard deviation, entropy in bits, interquartile range, skewness and excess kurtosis. Percentiles interpolate adjacent ranks for unit counts. When a weighted color distribution contains partial coverage, percentiles use the first level reaching the requested cumulative weight and average adjacent occupied levels at an exact boundary. Skewness and kurtosis are `null` for a constant channel.

See the [configuration schema](engine/schemas/analysis.schema.json) and [result schema](engine/schemas/analysis-result.schema.json).

</details>

### Convolution and parallel processing

**Kernel dimensions.** Each [kernel](engine/include/filters/operations/kernel.hpp) derives its size from its matrix. The constructor checks that the matrix is square with a positive odd side length. The registry caps box blur at 255 × 255 before allocation. Mirror padding repeats the reflection when the kernel extends beyond a single reflection of the image.

**Automatic kernel separation.** For kernels larger than 5 × 5, the engine checks for rank one when `splitKernelEnabled` is enabled. Gaussian Blur constructs its kernel from one vector of weights and can skip the rank check. A separable kernel runs as a horizontal pass followed by a vertical pass. At stride 1, the 9 × 9 blur above takes 18 samples per pixel across both passes instead of 81. Other kernels use the full two-dimensional convolution.

**Sampling and borders.** Convolutions use centered padding to preserve image dimensions at stride 1. Increase `stride` to sample fewer positions, use `scale` and `offset` to adjust the response, and choose a border mode to control how the kernel samples beyond the image.

**Parallel execution.** The engine processes the batch one image at a time. Within an image, convolution and point filters divide rows among worker threads. The default worker count follows the hardware concurrency reported by the runtime. The [WASM build](engine/wasm/build.mk) provides seven workers. One runs `processImage`, so [row scheduling](engine/include/execution/parallel_for_rows.hpp) caps parallel work at six workers to avoid exhausting the pool.

The [thread scaling paper](benchmarks/threads/batchpix-thread-scaling.pdf) compares 1, 2, 3, 4, 6 and 8 row threads in Chromium and native C++ across five image sizes. It also measures the startup and memory cost of a larger WebAssembly worker pool. [Data and reproduction steps](benchmarks/threads/README.md).

### Color and precision

The engine loads 8-bit RGB inputs into floating-point channels using a gamma of 2.2 to approximate linear light. Keeping intermediate results in `image<float>` avoids rounding back to 8 bits after each filter. On export, the engine applies the inverse gamma, clamps the channels to `[0, 1]` and converts them to 8-bit values.

**WebP** supports still images up to 16,383 pixels per side. Select `.webp` and open **Config → WebP compression**. Lossy mode defaults to quality 80 (0–100). Lossless preserves the processed 8-bit raster, including RGB under fully transparent pixels, and ignores the quality setting. The engine applies EXIF orientation on input. It does not copy metadata to the output. Animated WebP inputs are rejected.

For example, use the following document for lossless conversion. To use lossy compression, change `webp_mode` to `"lossy"` and optionally add `"webp_quality": 85`. Auto uses these settings only for WebP outputs.

```json
{
  "pipeline": [],
  "output_extension": "webp",
  "webp_mode": "lossless"
}
```

JPEG input and output support `.jpg`, `.jpeg`, `.jfif` and `.jpe`. Auto retains the extension. All four options use the same JPEG encoder and differ only in filename extension. Set **Config → JPEG quality** or use the top-level JSON field `"jpeg_quality": 90`. Values range from 1 to 100 and default to 90. In Auto mode, the setting applies only to JPEG outputs. PGM export writes 8-bit grayscale using rounded 0.299 R + 0.587 G + 0.114 B on gamma-encoded channels.

PNG, WebP and TGA output preserve 8-bit transparency. **Config → Background color** sets the fill for JPEG, BMP, PGM and PPM. The optional JSON field `background_color` takes three linear RGB values from 0 to 1 and defaults to white (`[1, 1, 1]`). The engine composites in linear light before output gamma.

Flip moves opacity with the image. Convolutions with stride sample opacity at the kernel center. Nine filters offer [transparency controls](docs/filters/README.md#transparency) for soft edges, pixelated silhouettes, glow, color fringes and edge detection. Select the raw mode in Analysis to include hidden RGB.

### Additional features

- **Histogram analysis.** Request grayscale, red, green, blue, intensity, value or chroma histograms. The web viewer plots the 256-bin counts on demand. The CLI also writes PNG charts.
- **Progress and timing.** The CLI reports each file as it runs and prints the total elapsed time for the batch.

## Performance

The [benchmark suite](benchmarks/README.md) covers processing, interactive editing and export. Each study includes the measurements and instructions for reproducing them in Chromium.

### Memory management

Removing a redundant file open in the WASM engine eliminated one leaked file handle per output. Across 27 runs with the fix, the open file count stayed constant. For batches of 100 images at 1280 × 720 with Invert, median peak browser memory **above the warmed-up baseline** fell by 30–41%. Median processing times changed by less than 3% in either direction.

| Format | Before | After |
|---|---:|---:|
| JPEG | 82.3 MiB | 57.9 MiB |
| PNG | 430.1 MiB | 255.6 MiB |
| PPM | 600.5 MiB | 352.6 MiB |

[WASM file handle study](benchmarks/wasm-file-handles/README.md) · [Raw measurements](benchmarks/wasm-file-handles/results.jsonl)

### Earlier comparison of batch processing strategies

For 100 copies of the same PPM image, processing one image at a time reduced median peak browser memory (PSS) from **583.3 to 430.5 MiB** (26.2%). Loading and processing took 4.433 seconds, down from 8.218 seconds. For 100 JPEGs the same operation took 9.06 seconds, up from 8.92 seconds.

[Read the paper](benchmarks/memory-management-improvements/batchpix.pdf) · [Method and results](benchmarks/memory-management-improvements/README.md)

### Automatic batch processing benchmarks

The original Live Preview study measured full-batch processing, now called **Auto Process**. On the test machine, with one inversion, a 720p JPEG took **198 ms** to process and a 4K JPEG took **1,439 ms**. Both times exclude the 350 ms delay after editing. The study compares image count, encoded bytes, pixel count and filter cost as signals for suggesting manual processing.

[Read the paper](benchmarks/live-preview/batchpix-live-preview.pdf) · [Method and results](benchmarks/live-preview/README.md)

### ZIP export speed

Exporting 100 prepared PPM files took **2.28 seconds** with the streaming exporter and 13.01 seconds with the previous Blob exporter. The median export time fell by 82.5% and the archive grew by 2.26%.

[Method and results](benchmarks/streaming-zip-export/README.md) · [Raw measurements](benchmarks/streaming-zip-export/results.jsonl)

### Export memory

For 200 JPEGs (941 MiB), median additional browser memory was **4,727.3 MiB with Blob**, **169.2 MiB with streaming ZIP** and **194.3 MiB with Folder**. Moving from Blob to streaming ZIP reduced the increase above idle by 96.4% and total peak memory by 92.7%.

Folder used the least additional memory in all three PPM groups. At 200 PPMs it needed 72.1 MiB above idle, compared with 140.2 MiB for streaming ZIP. The trade-off was output size, with 154.18 MiB of individual files versus a 69.31 MiB ZIP. These measurements used simulated pickers and real browser storage.

[Read the paper](benchmarks/export-memory/batchpix-export-memory.pdf) · [Method and results](benchmarks/export-memory/README.md)

## Architecture

In the React application, images stay in the browser throughout processing. The server manages accounts and stores reusable pipeline definitions. Sharing a preset lets someone else apply your filters to their own images.

```mermaid
flowchart TB
    subgraph Browser
        UI[App] <-->|Actions and state| Controller[useEngineController]
        UI <-->|Editor and file references| Saved[(IndexedDB)]
        UI --> Preview[usePreviewController]
        subgraph Sources[Workspace source strategies]
            Files[Selected files] --> UploadStrategy[UploadStrategy]
            Local[User-selected input directory] --> FolderStrategy[LocalFolderStrategy]
        end
        UploadStrategy -->|Upload files| Controller
        FolderStrategy -->|Scan files and upload to MEMFS| Controller
        Controller -->|Images, pipeline and progress| Scheduler[BatchScheduler.ts]
        Scheduler <-->|Create pipeline once, process one image per call| Bridge[wasm_bridge.cpp]
        Bridge --> Engine[processSingleImage]
        Engine -->|Apply filters| Pipeline[Pipeline]
        Controller -->|MemfsAccessor| FS[(MEMFS)]
        Scheduler <-->|Load inputs and read outputs| FS
        Engine <-->|Active image and statistics| FS
        Scheduler -->|Folder mode| Direct[FolderResults]
        Direct -->|Write results| OutputFolder[User-selected output directory]
        Direct -->|Result reference| Preview
        Scheduler -->|Upload mode| Store[OutputStorage]
        Store --> OPFS[(Origin private file system)]
        Files -->|Original file reference| Preview
        OPFS -->|Processed result| Preview
        Preview --> ImageViewer[ImageViewer] --> UI
        Controller --> Export[useExport]
        Store -->|Paths and handles| Export
        OPFS -->|File streams| Export
    end
    Export -->|zipExporter| Disk[User-selected ZIP file]
    Export -->|folderExporter| ExportFolder[User-selected export directory]
    subgraph Server
        API["Fastify API"] <-->|Knex.js| DB[("PostgreSQL")]
    end
    UI <-->|Accounts and presets| API
    API <-->|Token exchange| Google["Google OAuth"]
```

### Image processing in the browser

[useEngineController](frontend/src/hooks/useEngineController.ts) keeps references to the original files. On **Process**, [runBatch](frontend/src/engine/BatchScheduler.ts) passes the pipeline JSON and all input names to the [wasm_bridge.cpp](engine/wasm/wasm_bridge.cpp). The C++ [Pipeline](engine/src/pipeline/pipeline.cpp) validates the steps and resolves their functions once. Invalid settings or duplicate output paths stop the batch before any image enters the engine. Statistics filenames retain the complete output name, including its extension. The sequence below shows **Process** in **Upload files** mode.

```mermaid
sequenceDiagram
    participant C as useEngineController
    participant S as BatchScheduler.ts
    participant B as wasm_bridge.cpp
    participant F as MEMFS
    participant O as OutputStorage
    C->>S: runBatch with onProgress callback
    S->>B: createPipeline(document, names)
    break Validation failed
        B-->>S: Validation error
        S-->>C: Reject batch with error
    end
    B-->>S: Pipeline handle and output names
    S->>O: OutputStorage.create()
    S-->>C: onProgress(items, 0)
    loop Each input in selection order
        S->>F: MemfsAccessor.loadInput(image)
        S->>B: processImage(pipeline, name, callback)
        B->>F: Worker writes image and statistics to /output
        B-->>S: Completion callback
        S->>O: save(memfs.outputs())
        S->>O: image(outputs[index])
        O-->>S: FileSystemFileHandle
        S->>F: MemfsAccessor.clearTemporaryFiles()
        S-->>C: onProgress(items, completed)
    end
    S->>B: pipeline.delete()
    S-->>C: Return completed batch storage
```

[MemfsAccessor](frontend/src/memfs/MemfsAccessor.ts) clears the active image's temporary files even on failure. A worker runs [processSingleImage](engine/src/pipeline/process_single_image.cpp). The remaining workers can split filter work across rows. **Cancel** lets the current operation finish. [FolderResults](frontend/src/storage/LocalFolder.ts) writes each completed result directly to the chosen directory. The upload path commits a new batch only after every image succeeds.

### Storage and previews

| Layer | Lifetime and contents |
|---|---|
| [IndexedDB](frontend/src/features/workspace/repository.ts) | One versioned `settings/active` record in `batchpix-workspace`. The [source strategies](frontend/src/features/workspace/strategies) store metadata and available file handles. Original image bytes stay out of IndexedDB. |
| [MEMFS](frontend/src/memfs/MemfsAccessor.ts) | The active image, its output and statistics during a WASM call. The scheduler clears these files between inputs. |
| [OPFS](frontend/src/storage/workspace.ts) | Private storage for upload results and separate temporary previews. Web Locks protect active sessions while startup cleanup removes abandoned directories. |
| [Local folder](frontend/src/storage/LocalFolder.ts) | User-selected directories. Results persist on disk independently of browser storage. |

The [workspace coordinator](frontend/src/features/workspace/WorkspaceCoordinator.ts) uses Web Locks for exclusive autosave and BroadcastChannel to request a transfer. The editor waits 500 ms after edits before saving. This delay is independent of automatic processing.

[runPreview](frontend/src/engine/PreviewScheduler.ts) uses the same engine as the batch scheduler and skips statistics. [usePreviewController](frontend/src/hooks/usePreviewController.ts) cancels obsolete work and releases temporary storage. [useImagePreview](frontend/src/hooks/useImagePreview.ts) creates display URLs only for the selected original and result. Switching images releases those URLs. PPM, PGM and TGA display uses a temporary PNG while exports keep the original output bytes.

### Streaming export

[useExport](frontend/src/hooks/useExport.ts) coordinates both destinations. The [folder exporter](frontend/src/export/FolderExporter.ts) checks paths and resolves conflicts before opening a writer. It streams each OPFS file separately and rechecks the destination before closing. Concurrent changes can still occur between a check and a write.

Choosing **Download → .zip** calls the [Exporter](frontend/src/export/Exporter.ts) strategy with relative paths, file handles, a progress callback and a cancellation signal. [zipExporter](frontend/src/export/ZipExporter.ts) requires `showSaveFilePicker`. If the picker is unavailable, the app disables ZIP export and retains the results in the current tab.

```mermaid
flowchart LR
    A[Choose destination] --> B[Open writable file]
    B --> C[Read one OPFS entry as a stream]
    C --> D[Append ZIP entry and report progress]
    D -->|More entries| C
    D -->|Last entry| E[Write central directory and close file]
    C -->|Cancel or failure| F[Abort pending writes and retain batch]
    D -->|Cancel or failure| F
```

zip.js stores JPEG and PNG bytes directly and requests DEFLATE level 6 for PPM and JSON. The counter includes statistics. Each write can wait for the destination to catch up. Buffers hold data in transit and ZIP metadata grows with the entry count. The app never assembles a complete ZIP Blob. Cancel before finalization to discard pending writes and retry from the same results.

See the [batch memory study](benchmarks/memory-management-improvements/README.md) and [ZIP export comparison](benchmarks/streaming-zip-export/README.md) for measurements and reproduction steps.

### Accounts and presets

Google sign-in uses browser redirects. Fastify exchanges the authorization code with Google, verifies the ID token and sets a session cookie. The React app uses the API to load the signed-in user's profile and browse presets.

The [Pixel Creatures editor](#pixel-creatures) lets you update your avatar independently of your username. The header and community presets display the same versioned PNG.

The [pixel creatures package](packages/pixel-creatures/README.md) defines the editor, catalog and drawing instructions. The server validates the selection, generates the image and stores the editable configuration and PNG in PostgreSQL. The API accepts no uploaded pictures. Run the database migrations before serving the new API. Docker Compose builds from the repository root to include the shared package.

Use **Change username** in the account menu to rename a profile. Saving a new name starts a 30-day wait. Accounts created before this change can rename immediately. The server checks the date and keeps the account ID, login and published presets intact.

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

Fastify checks session expiry and revocation on private routes. A preset can only be deleted when its author matches the signed-in user. The [architecture guide](ARCHITECTURE.md) covers session handling, the SVG icons generated from preset IDs and how the browser manages batch files.

See the [React API clients](frontend/src/api), [Fastify controllers](backend/src/controllers), [OAuth service](backend/src/services/auth.services.js) and [database queries](backend/src/repos).

## Development

Run the following commands from the repository root after cloning.

### React application

Install Node.js 22.12 or newer, npm and Docker Compose. The repository includes a compiled WebAssembly engine.

```sh
npm ci --prefix frontend
npm run dev
```

Docker Compose starts PostgreSQL and Fastify. Vite opens [the React app](http://localhost:5173) and forwards `/api` requests to Fastify on port 5500. Check [API health](http://localhost:5173/api/health) and [database health](http://localhost:5173/api/db-health) through Vite.

**Optional Google sign-in.** Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REDIRECT_URI` in `backend/.env` using [the environment example](backend/env-example). Register `http://localhost:5500/api/auth/google/callback` as the local redirect URI and restart the services. Without these settings, Google sign-in is disabled.

Stop Vite with Ctrl+C, then run `npm run dev:down` to stop the containers and retain the database volume.

### Native CLI

Install C and C++17 compilers, CMake 3.20 or newer, Python 3.8 or newer, Make and Git. The native and WASM builds use the Python standard library to generate channel definitions from the [statistics schema](engine/schemas/analysis.schema.json). Clone the repository with its Catch2 submodule. The first native and WASM builds each download the pinned [libwebp source](engine/third_party/webp/CMakeLists.txt) and verify its SHA-256. Both builds require CMake. The browser runs the compiled codec locally without a network request.

```sh
git clone --recurse-submodules https://github.com/SNManja/Batchpix.git
cd Batchpix
make build
```

For an existing checkout, run `git submodule update --init --recursive` before building.

Put your input images in `pics/` and edit [pipeline.json](pipeline.json). From the repository root, create `output/` with `mkdir -p output`, then run `./build/imgengine` or `make run`. Results go to `output/`.

| Command | Purpose |
|---|---|
| `./build/imgengine --threads 1` | Run row filters on the calling thread |
| `./build/imgengine --threads 4` | Limit parallel row processing to four workers, up to hardware concurrency |
| `./build/imgengine --threads auto` | Use the default hardware concurrency and report filter time like the other explicit modes. See the [thread benchmark](benchmarks/threads/README.md) |
| `./build/imgengine --help` | Show CLI options and the JSON format |
| `./build/imgengine --list` | List filters, parameters and descriptions |
| `./build/imgengine --histograms` | List supported histograms |
| `make test` | Build and run the Catch2 suite through CTest |
| `make golden-test` | Compare CLI and WASM output with [golden images](engine/tests/golden/README.md) and generate a visual report |
| `npm test --prefix frontend` | Test PPM decoding with Node.js 22.18+ |
| `npm test --prefix backend` | Test logging and Publish. Set `BATCHPIX_TEST_DATABASE_URL` to an isolated PostgreSQL 16 database to include authentication integration tests. |

### Web directories

| Directory | Purpose |
|---|---|
| [frontend/](frontend) | React app, Vite configuration and the compiled engine in `frontend/wasm/`. The root `npm run dev` script starts this app. |
| [backend/](backend) | Fastify API, PostgreSQL migrations and Docker Compose configuration. |
| [engine/wasm/](engine/wasm) | C++ bridge and Emscripten build rules for both modes of the React app. |

For a static React preview, follow the [frontend build instructions](frontend/README.md#build-and-preview). Run `npm run build` to bundle React and copy the engine files to `frontend/dist/wasm/`. Serve the build with `npm run preview --prefix frontend`. Use `npm run dev` for the local API and database.

### Engine layout

The root Makefile keeps the same commands for native and browser builds. Both targets share `engine/src/` and `engine/include/`.

| Command | Build configuration | Output |
|---|---|---|
| `make build` | The root CMake project loads [engine/CMakeLists.txt](engine/CMakeLists.txt) and links the core with `engine/cli/main.cpp`. | `build/imgengine` and `build/imgengine_tests` |
| `make test` | Catch2 runs cases in `engine/tests/` against images from `pics/`. | `build/test_output/` |
| `make wasm` | [Emscripten rules](engine/wasm/build.mk) compile the core with `engine/wasm/wasm_bridge.cpp` and preload only the built-in presets from `assets/presets/`. | `build/web/` |
| `make wasm-validator` | Builds the standalone C++ preset validator for Node with Emscripten. | `backend/src/wasm/` |
| `make dist` | Rebuilds both WASM targets and packages the full React app for Fastify. Requires Emscripten and `npm ci --prefix frontend`. | `backend/dist/` |

For a CLI-only build without Catch2, run `cmake -S engine -B build/cli -DBUILD_TESTING=OFF` followed by `cmake --build build/cli`. The executable is `build/cli/imgengine`.

### Per-image profiling

Run `./build/imgengine --profile > profile.json` to process the usual batch and capture JSON timings in milliseconds. Add `--threads 1` to measure a single row thread. Each image includes exclusive pipeline stages and a breakdown by enabled filter, preserving the original step indices. The browser module exposes the same image report through `processImageProfiled`. See [stage definitions, measurement overhead and examples](benchmarks/profile/README.md).

### Automatic vectorization

Use `SIMD=ON` or `SIMD=OFF` at compile time. Both builds run the same filters with the same threading options. Without a flag, native builds allow autovectorization and browser builds omit SIMD128. The default paths above stay unchanged.

| Selection | Native output | WebAssembly output |
|---|---|---|
| `SIMD=ON` | `build/native-simd/` | `build/wasm-simd/` |
| `SIMD=OFF` | `build/native-scalar/` | `build/wasm-scalar/` |

```sh
make test SIMD=OFF
make test SIMD=ON
make benchmark-compare
# Activate Emscripten for these two commands.
make golden-test SIMD=OFF
make golden-test SIMD=ON
```

Use `make build SIMD=ON` or `make wasm SIMD=ON` to build one target. For direct native CMake builds, set `-DBATCHPIX_SIMD=ON` or `OFF`. The option controls GCC and Clang autovectorization in `imgengine_core`. The compiler still decides which loops benefit. External codecs can use their own SIMD. The ON browser bundle requires WebAssembly SIMD128. Building a variant leaves the frontend bundle untouched. See the [comparison method and reports](benchmarks/point-transforms/README.md#comparar-simd-on-y-off).

### Rebuilding WebAssembly

React loads its own copy of the engine from `frontend/wasm/`. After changing C++ code or bundled assets, activate Emscripten (tested with 4.0.23), rebuild and copy all three files together. Reload the app to pick up the new module.

```sh
make wasm
make wasm-validator
cp build/web/engine.js build/web/engine.wasm build/web/engine.data frontend/wasm/
```

### Demo builds and deployment

Run `npm run build:demo` followed by `npm run preview:demo` to test `frontend/dist-demo/`. Serve the demo over HTTPS or localhost. On hosts without isolation headers, a service worker reloads the page once to enable WebAssembly threads.

[GitHub Actions](.github/workflows/compile-test-deploy.yml) runs on pull requests and pushes to `main`. It runs [Catch2](engine/tests/README.md), tests the PPM decoder, rebuilds WebAssembly, tests the API with PostgreSQL 16 and the rebuilt validator, lints React and builds both modes. Only successful runs on `main` [publish the demo to GitHub Pages](.github/workflows/pages.yml).

The [`legacy-frontend` archive](https://github.com/SNManja/Batchpix/tree/legacy-frontend) preserves the previous JavaScript interface for reference.

### Dependencies and testing

Run the frontend checks from the repository root after installing frontend dependencies. The decoder test requires Node.js 22.18 or newer.

```sh
npm --prefix frontend run lint
npm test --prefix frontend
npm run build
npm run build:demo
```

The [browser tests](frontend/tests/browser) exercise manual and automatic processing, cancellation, workspace recovery and file access. The folder tests use isolated browser directories. Also check the native file picker and permission prompts on the target device.

- **Engine I/O** — nlohmann/json parses pipeline definitions. stb_image and stb_image_write handle PNG and JPEG files. WebP uses libwebp 1.6.0 ([license](engine/third_party/webp/COPYING), [patent grant](engine/third_party/webp/PATENTS)).
- **Browser tools** — CodeMirror provides JSON editing and zip.js streams batch downloads.
- **Backend** — Fastify serves the API. Knex.js manages PostgreSQL queries and migrations.
- **CI** — GitHub Actions builds the native and WebAssembly targets and runs the native Catch2 suite. The deployment job publishes the demo after both jobs pass.

Run `npm ci --prefix backend` and `npm test --prefix backend` to check authentication logging and Publish with the Node WASM validator. To include session, account and preset ownership tests, set `BATCHPIX_TEST_DATABASE_URL` to an isolated PostgreSQL 16 database before running the tests. The suite creates and removes a temporary schema.

## Roadmap

The detailed [frontend backlog](toFix.md) and [engine backlog](engine/toDoEngine.md) track implementation notes and verification steps.

### Web application

- [x] Build and reorder filter pipelines visually, duplicate steps and reset their parameters.
- [x] Switch between visual and JSON editing and browse the C++ filter registry.
- [ ] Add a reference for the full pipeline JSON schema.
- [x] Add Google sign-in and username setup.
- [x] Add search, sorting and pagination for presets.
- [x] Publish the standalone React demo from `main`.
- [ ] Verify preset publishing end to end.
- [ ] Deploy the full application with its API and database.
- [x] Set output prefixes, suffixes and formats in Friendly and JSON.
- [x] Remove individual images and keep ZIP downloads limited to the current batch.
- [x] Let authors delete their own presets.
- [x] Preview PPM files directly and validate P6 inputs.
- [x] Normalize JPEG and PNG EXIF orientation before applying filters.
- [x] Preview one image and process the whole batch on desktop and mobile.
- [x] Select Live Preview or Auto Process and remember the choice across sessions.
- [x] Customize pixel creatures and allow username changes every 30 days.
- [x] Configure histograms and descriptive metrics in Friendly.
- [x] Inspect the selected result with interactive histograms and independently scrolling metrics.
- [ ] Preserve JSON undo history when switching editor modes.
- [ ] Add batch size limits based on available browser memory.

### Memory management and export

- [x] Restore the last workspace from browser storage and coordinate autosave across tabs.
- [x] Process local folders with selectable overwrite policies and optional recursive input.
- [x] Load previews on demand and release object URLs.
- [x] Validate once per batch and stage one image at a time in MEMFS.
- [x] Limit row workers to the available WASM thread pool.
- [x] Store results from **Upload files** in OPFS and restore the previous batch on cancellation or failure.
- [x] Stream ZIPs to a chosen file and benchmark export speed.
- [x] Compare [peak RAM during export](#export-memory) for Blob, streaming ZIP and direct folder export.
- [x] Support direct folder export with conflict review.
- [ ] Evaluate export options for browsers without a save picker.

### Engine

- [x] Bound Bayer matrix allocation in the engine.
- [x] Validate filters and parameters against the C++ registry once per batch in Process and the CLI.
- [x] Validate presets on the server against the C++ registry before publishing.
- [ ] Evaluate live validation in the editor.
- [x] Document filter parameters, useful starting values and Sobel settings in the [filter guide](docs/filters/README.md).
- [x] Document [histogram interpretation](#image-analysis).
- [ ] Add 16-bit PNG and HDR support.
- [ ] **High priority.** Measure decoding, filter execution and encoding separately. Compare scalar WASM, automatic SIMD, vectorization-friendly loops and selected manual intrinsics with one and multiple threads.
- [ ] Evaluate worker reuse, filter fusion and tiled processing for cache locality.
- [ ] Explore WebGPU acceleration and compare end-to-end results with the CPU pipeline.
- [ ] Evaluate compile-time specialization of convolution filters.
- [ ] Add convolution dilation and valid padding. Evaluate alignment for even-sized kernels.
- [ ] Extend filter parameters and add gain, normalization and clamping controls.
- [ ] Test and register the experimental 1D lookup table filter and explore gradient generation and 3D lookup tables.
- [ ] Include the filter sequence and parameter values alongside exported histogram data.
- [ ] Explore computer vision applications.
