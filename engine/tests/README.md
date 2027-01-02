# Engine tests

Run `make test` from the repository root. CMake builds the engine and Catch2,
then CTest runs each case separately. To run a subset after building, use
`./build/imgengine_tests "[kernel]"` or another tag from the table.

| Directory | Catch2 tags | What the tests check |
| --- | --- | --- |
| [batch](batch) | `[batch]`, `[identity]` | File processing, pixel equality, validation before cleanup, warnings and conversion without filters |
| [filters](filters) | `[filters]` | Gaussian weights, color and artistic effects, diffusion, partial pixel blocks and bounds |
| [registry](registry) | `[registry]` | Parameter bounds, fixed arrays, defaults and direct calls |
| [convolution](convolution) | `[kernel]` | Sobel and Scharr magnitudes, kernel shape, blur limits and mirror padding on small images |
| [dithering](dithering) | `[dithering]` | Floyd-Steinberg seed validation and repeatability, Bayer pattern, ties, source preservation, signed gamma and LoG responses in raw and clamped dithering |
| [transform](transform) | `[mirror]` | Flip direction, center lines and double flips |
| [fixtures/pipelines](fixtures/pipelines) | | JSON inputs for batch identity tests |

Tags can overlap. For example, the batch validation test also carries
`[registry]` because it checks when the engine applies registry rules.

## Inputs and outputs

Run `make golden-test` separately to compare CLI and WASM against the checked-in reference PNGs. The [golden image input set](golden/README.md) includes 15 photographs and 10 deterministic patterns. See the [local gallery](golden/index.html).

The identity tests run JSON pipelines against [pics](../../pics) and compare
decoded PNG and PPM pixels with their inputs. JPEG re-encoding is lossy, so
these tests exclude JPEG from exact comparisons. Each pipeline writes to
`build/test_output/<pipeline>/` so concurrent CTest cases can use the same
output suffix. The batch validation test creates its own temporary files.

## Adding a test

1. Add a `*_test.cpp` file under the relevant directory or extend an existing case.
2. Give each Catch2 case a unique name and a tag. For a new identity pipeline,
   add a JSON fixture and call `checkIdentity` with its filename stem.
3. Run `make test` and check discovery with `ctest --test-dir build -N`.

The [CMake target](CMakeLists.txt) discovers test sources recursively.
[GitHub Actions](../../.github/workflows/compile-test-deploy.yml) runs the same
executable with the JUnit reporter and uploads the report and generated
images as `test-artifacts`. Keep generated outputs in the build directory.
