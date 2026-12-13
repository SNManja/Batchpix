# Batchpix ![CI/CD Status](https://github.com/SNManja/Batchpix/actions/workflows/compile-test-deploy.yml/badge.svg)

Batch C++ image processing engine focused on highly configurable, multithreaded float pipelines for technical and artistic workflows, operable in any web browser.

<p align="center">
  <img src="preview.png" alt="Banner" width="100%">
</p>

> [!TIP]
> **[Try Batchpix in your browser](https://snmanja.github.io/Batchpix/)**
> The demo runs entirely in your browser. Login and community presets require the backend and are unavailable in this version.

## Architecture

The project is structured as a monorepo composed of three main layers:

- **C++ Core Engine**
    - Multithreaded float pipeline
    - Filter registry
    - Histogram computation
    - JSON pipeline execution

- **WebAssembly Bridge**
    - Emscripten compiled runtime
    - JS ↔ C++ bridge
    - Threaded execution inside the browser

- **Web Application**
    - Tailwind + Vanilla JS frontend
    - Pipeline editor (CodeMirror)
    - Batch image management
    - Backend (Express + PostgreSQL) for user presets

## Engine Capabilities

- **Multiformat:** Support for PPM, JPEG, and PNG files with automatic or user-defined output format conversion.
- **Full Linear Pipeline**: Processes images using a Linear Space [0,1] float representation. This ensures physically-accurate filter mathematics and maximum precision between stages, preventing the common "darkening" or color shifting issues of standard 8-bit pipelines.
- **Broad spectrum of filters**: Convolutional, Point, Geometric, Gradients and Dithering filters with a broad range of parameters to maximize user's control over the pipeline.
- Supports "Same" padding strategy to maintain spatial correspondence, with configurable stride.
- **Histogram support**: greyscale, channel (r,g,b), intensity, value and chroma. With **Graph plotting**.
- **Filter chaining** with **JSON-based** pipeline specifications. This enables complex filter chaining with custom parameters and readable configuration. Plus being able to save configurations as templates.
- **WebAssembly Integration**: C++ engine compiled via Emscripten for high-performance, client-side image processing without server-side dependencies
- **Interactive Web Interface**: A user-friendly interface built with JavaScript and Tailwind CSS to facilitate real-time filter tuning and pipeline experimentation.
- **Multithreading**: Convolution and point filters are parallelized across multiple threads within a single image for improved performance (up to +50% speedup in convolution-heavy pipelines).
- **Automatic Separable Convolution** (Rank-1 Detection): The engine detects rank-1 convolution kernels at runtime and factorizes them into the outer product of two vectors. Reducing complexity from O(k²) to O(2k) with identical mathematical output. This allows extremely large kernels (e.g. 100×100 Gaussian blur) to run in seconds instead of minutes.

## Potential goals for the future

- Applying this engine to computer vision
- Performance optimizations

## How to run

1. Clone the repo.
2. Compile with `make` command on your terminal
3. Add your images (png, jpeg, ppm) on `./pics` and edit `./pipeline.json` for configuration
4. Use `./build/imgengine` to process your images in batch
5. Obtain the resulting images from `./output`

# Documentation

For the web version, documentation is available via the in-app help button.

For the native version of the engine, documentation is accessed through the CLI, executing the engine with these flags:

- `--help` for capabilities, commands and JSON format
- `--list` for list of filters, parameters and descriptions
- `--histograms` for list of histograms supported

# Dependencies

This project avoids external computer vision libraries (like OpenCV), the main goal is making a powerful pipeline from scratch. All filters and processing stages are implemented from scratch.
External libraries are used only for I/O and auxiliary tooling:

- JZip: For compression of batch download (web frontend)
- CodeMirror 6: Better IDE for json pipeline (web frontend)
- nlohmann json: Modern JSON parsing (backend).
- stb_image and stb_image_write: PNG and JPEG decoding and encoding (backend).
- Catch2: For building a robust and scalable test suite for the C++ main engine.
- express.js + knex for the postgres backend.

## WEB - To do

- Host current version with backend and logins in some host, so the live demo is updated to the current state of the project
- Some custom suffix results failing to be fetched on the front.
- Some jpeg examples just do not work.
- Add maximum upload capacity (memory size pre-defined so user do not exceed browsers limits)
- Port entire frontend to react. Main reasons are: Scalability,

## Engine - To do (Paused until backend is hosted and working)

- Improve registry and documentation. Add params info and usual/correct values for each one.
- Add 16 bit color compatibility for PNG
- Adding thread pool to improve efficiency (creating and joining threads hits hard on the performance of web implementation)
- Lower cache misses in filter threads by applying a tiling strategy
- Check common sobel parameters and implement them
- Improve histogram (provide some kind of guide on values). And document them better
- Add dilation parameter to convolution.
- Add common postprocessing parameters (white balance, gain, gamma, normalization, clamping, etc)
- Add custom parameters to already implemented filters
- Median filter
- Add HDR compatibility
- Output info, like histograms calculated, filters applied, settings used would be cool to implement.
- Check easy performance improvements
- Implement "Valid" padding strategy
- Evaluate if even kernels have any utility, and make them usable check how to handle them well.
- Make a template driven applyConvolution so it generates different versions of the function in compile time. The main goal of this would be performance optimization (Less function calls with inlining).
- Simple pipeline support via cli using stdin stdout, supporting pipes in posix systems
- Implement LUTs 1D (filter is done needs testing), gradient maker and maybe LUTs 3D
