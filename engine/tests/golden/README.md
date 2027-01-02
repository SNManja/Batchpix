# Golden image regression tests

Run `make golden-test` from the repository root with the native build prerequisites and Node.js 22. The first run installs the locked PNG decoder locally. This target rebuilds the CLI and uses the WASM bundle in `frontend/wasm/`. After changing the engine, run `make wasm` then `WASM_DIR=build/web make golden-test` to test the new module. CI builds both targets and checks them separately. The WASM runner loads the real Emscripten pthread module in Node, without the React UI.

Open `build/golden/index.html` or read `build/golden/results.json`. Exit codes from [run.cjs](run.cjs) are 0 for success, 1 for differences and 2 for a setup or execution error. Use `node engine/tests/golden/run.cjs --cli` or `--wasm` after building to run a single target. The last run replaces the report.

## Testing both vectorization modes

With Emscripten active, run `make golden-test SIMD=OFF` and `make golden-test SIMD=ON`. Each command builds the matching native CLI and WASM module, then tests both against the same references. The reports are in `build/native-scalar/golden/` and `build/native-simd/golden/`. To retest already compiled binaries, use `BUILD_DIR=build/native-simd WASM_DIR=build/wasm-simd node engine/tests/golden/run.cjs` or replace both instances of `simd` with `scalar`.

## What runs

- [cases.json](cases.json) selects one input per built-in preset and one isolated recipe per registered filter. The suite checks coverage against the current preset directory, the engine registry and the input manifest. Add cases when adding filters, presets or inputs. Preset steps come directly from `assets/presets/`. The packaged WASM presets must match them. Output is forced to PNG with no naming options or statistics.
- Each CLI run processes one input with one row worker in an isolated temporary directory. WASM runs the same inputs through `createPipeline` and `processImage` in MEMFS. The two targets share [one baseline](references/baseline.json).
- pngjs independently decodes each PNG as RGBA. Width, height and SHA-256 of every decoded byte must match, including RGB under zero alpha. There is no tolerance. The baseline also locks the recipe and input hashes, so a change to either requires review even for identical output. The recorded revision identifies the Git HEAD at generation time.
- On a mismatch, inspect the reference, output, amplified difference map and recipe. Red marks RGB, cyan marks alpha, magenta marks missing image area. The percentage uses the union of both images. Maximum absolute channel errors are measured on the overlap.
- `make golden-probe` changes the gamma parameter in memory, requires real pixel failures on both engines and reruns the normal suite. See `build/golden-probe/index.html` for the intentional failure.

## Reviewing deliberate changes

Inspect failures before running `make golden-update`. This explicit command replaces the reference PNGs and metadata for the full suite only after CLI and WASM agree. It refuses to run in CI. Review the resulting diff and run `make golden-test` again. Commit changed recipes, inputs and references together. Do not update references just to clear a failing check.

## Inputs

Open [the gallery](index.html) locally to review all 25 inputs. The [manifest](manifest.json) records paths, dimensions after orientation, groups and SHA-256 of the **input files**. These hashes detect fixture changes. Regression checks should compare decoded output pixels, including alpha, against separately approved references.

| Group | Count | Intended coverage |
| --- | ---: | --- |
| [Primary photos](inputs/photos) | 12 | Skin, fur, foliage, architecture, silhouettes, neon, saturated colors, gradients and shadows |
| [Special photos](inputs/photos) | 3 | Grain at native scale, small yellow flowers against a dark fence and isolated points of light |
| [Synthetic patterns](inputs/synthetic) | 10 | Exact colors, alpha, edges and sampling |

The optional local `originals/` directory for unmodified JPEGs is ignored by Git. Neither tests nor the gallery require it. The WebP copies contain pixels only. Their longest side is 512 px, preserving aspect ratio with integer rounding. The grain sample uses a centered 512 × 512 crop at 1:1. All 15 WebP files were compared to lossless PNG versions after decoding.

## Synthetic coverage

- `grayscale-ramp` covers all 256 neutral levels. `rgb-gradients` isolates channels. `hue-wheel` combines hue and saturation.
- `checkerboard` spans 1–32 px blocks. `one-pixel-lines` tests four directions. `bitmap-text` uses 1, 2, 4 and 8 px strokes and both contrast polarities.
- `seeded-noise` contains monochrome and color noise. `geometric-shapes` provides hard edges and flat areas.
- `alpha-edges` includes all alpha levels and nonzero RGB under zero alpha. `odd-borders` has distinct borders and a centered impulse on a 131 × 97 canvas.

## Reproduction

Run from the repository root. Generate into a scratch directory to avoid overwriting approved inputs. PNG compression bytes can vary with zlib versions.

```sh
python3 engine/tests/golden/generate_patterns.py build/golden-review/synthetic
```

For a deliberate photo refresh, use the local originals and a native Release build. The preparation tool normalizes EXIF orientation, averages source blocks in linear light, writes both formats and checks decoded equality.

```sh
make build
c++ -std=c++17 -O3 -Iengine/include engine/tests/golden/prepare_photos.cpp \
  build/libimgengine_core.a build/libwebp.a build/libsharpyuv.a -o build/prepare_photos
build/prepare_photos engine/tests/golden/originals build/golden-review/photos
```

Keep the inputs fixed while testing changes to filters and codecs. Refresh the manifest only when intentionally replacing an input.

## Profiling checks

Run `GOLDEN_PROFILE=1 make golden-test` to exercise the native JSON report and the WASM profiling callback. This also checks the ordered filter indices and the sum of exclusive stage timings against each image total. Both modes use the same baseline images.
