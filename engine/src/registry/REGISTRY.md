# The Batchpix filter registry

How does Batchpix know which C++ function to call when a pipeline says
`"filter": "alphaBlending"`? And how does the browser know to draw three
dials labeled **R**, **G** and **B**?

Both answers come from the **filter registry**. It holds one entry per
filter. Each entry pairs a callable C++ function with a description of
the inputs that function accepts.

```text
                       Filter registry
                              |
                getDescriptor("alphaBlending")
                              |
                       FilterDescriptor
                      /                \
              filterFunction()       parameters()
                     |                    |
              alphaBlending()        alpha, float[3]
                     |                /           \
              process pixels    validateJson()    toJson()
                                     |                |
                                report issues    Friendly + Help
```

The registry serves three callers. The executor asks **what to run**,
the validator asks **which inputs are valid**, and the browser asks
**what to show**. Each caller uses a different part of the same entry.

## Follow one filter from JSON to pixels

Suppose you invert a photo, then want to keep the inverted blue channel
but mix the red and green channels halfway back toward the original.

```json
{
  "pipeline": [
    { "filter": "invert" },
    { "filter": "alphaBlending", "params": { "alpha": [0.5, 0.5, 1] } }
  ]
}
```

[batchPipelineViaJson()](../pipeline/batch.cpp) constructs a
`Pipeline` once for the batch. It checks the steps against the
registry and resolves the functions for `invert` and `alphaBlending`.
For each image, `processSingleImage()` calls `Pipeline::apply()`.
It keeps the original and passes each function the current image, a
destination, and a context containing the checked step and the original.

```text
Original photo ----> invert() ----> current image ---+
       |                                             |
       |                                             v
       +---------------------> original ------> alphaBlending() ---> result
                                                     ^
                                                     |
                                     alpha = [0.5, 0.5, 1]
```

For one pixel, [alphaBlending()](../filters/blending/alpha_blending.cpp) computes
each channel as `current * alpha + original * (1 - alpha)`.

| Channel | Original | Current | Alpha | Result |
|---|---:|---:|---:|---:|
| Red | 0.2 | 0.8 | 0.5 | 0.5 |
| Green | 0.6 | 0.4 | 0.5 | 0.5 |
| Blue | 0.9 | 0.1 | 1.0 | 0.1 |

After each call, the executor swaps the source and destination. The
result becomes the input to the next step. The executor saves the original RGB in `ctx.base` only for pipelines
containing a descriptor marked with `requireOriginalSize()`. Other pipelines
receive an empty base and avoid the full image copy.

## What lives inside the registry?

[getFilterRegistry()](../../include/registry/filter_registry.hpp) creates
the shared registry on first use. It calls
[initFilterRegistry()](init_filter_registry.cpp) to assemble the catalog.

```text
FilterRegistry
  |
  +-- "invert"         FilterDescriptor
  |                      +-- function: invertFilter
  |                      +-- parameters: none
  |
  +-- "alphaBlending"  FilterDescriptor
  |                      +-- displayName: Alpha Blending
  |                      +-- category: Blending
  |                      +-- function: alphaBlending
  |                      +-- parameter: alpha
  |                            +-- type: std::array<float, 3>
  |                            +-- default: [1, 1, 1]
  |                            +-- labels: R, G, B
  |                            +-- rule: each value in [0, 1]
  |                            +-- uiHint: auto (three weight dials)
  |
  +-- "blur"           FilterDescriptor
  |                      +-- function: boxblurFilter
  |                      +-- parameters: size, stride, scale, ...
  |
  +-- ...
```

| Part | What it does |
|---|---|
| [FilterRegistry](filter_registry.cpp) | Finds filters by public name, rejects duplicate names and exports the catalog. |
| [FilterDescriptor](filter_descriptor.cpp) | Holds one filter's function, display name, description, categories and parameters. Parameter names must be unique within that filter. |
| [FilterParameterBase](../../include/registry/filter_parameter.hpp) | Lets a descriptor store integers, strings, arrays and other parameter types together. Callers can validate or serialize a parameter without knowing its C++ type. |
| [FilterParameter&lt;T&gt;](../../include/registry/filter_parameter.tpp) | Knows the concrete type. Checks the default at construction, reads values from steps and validates JSON. |
| [RestrictionTraits](../../include/registry/restriction_traits.hpp) | Selects the public type and the rule class at compile time. For example, a float gets a FloatRestriction. |
| [Restrictions](filter_restrictions.cpp) | Check bounds, parity and allowed strings. ArrayRestriction applies the element rule to each component. |
| [PipelineValidator](../validation/pipeline_validator.cpp) | Walks the steps and collects issues with their locations. It can run without loading an image. |

## Where does a default come from?

For `alpha`, start in [common.cpp](parameters/common.cpp). The definition
uses `RGB`, an alias for `std::array<float, 3>`. Here is the definition
with the description shortened.

```cpp
const FilterParameter<RGB> alpha(
    "alpha", RGB{1, 1, 1}, "RGB blending weights.",
    ArrayRestriction<float, 3>(
        FloatRestriction(RestrictionMode::Strict, 0, 1),
        {"R", "G", "B"}
    )
);
```

Two pieces of code use this definition.

```text
                    parameters::alpha
                     /              \
              clone()                ctx.read(parameter)
                 |                         |
         descriptor copy           Is alpha present?
                 |                   /           \
       exported default            yes            no
                 |                  |              |
         new editor step      read supplied RGB  [1, 1, 1]
```

- **Registration.** `d->addParam(parameters::alpha.clone())` gives the
  descriptor its own copy. The editor receives the default when it
  requests the catalog.
- **Execution.** `ctx.read(parameters::alpha)` returns the supplied
  array or the default. Omitting `alpha` keeps all three channels from
  the current image. Reading the step leaves its JSON unchanged.

A change to the default affects new editor steps and saved steps that
omit the parameter. A saved step with an explicit value keeps that value.

**Convolution filters** share five defaults through
[convolutionConfig](../../include/filters/operations/convolution.hpp). The definitions in
[convolution.cpp](parameters/convolution.cpp) take their defaults from that structure.
[makeConvolutionalParams()](init_filter_registry.cpp) clones those definitions
for each descriptor. At execution, the [configuration constructor](../filters/operations/convolution.cpp)
reads them through the context. The stride is immutable after construction.

## How validation works

**Process and the CLI** construct one [Pipeline](../pipeline/pipeline.cpp) per batch. Its constructor calls `validatePipeline()` before any image is read. The Publish endpoint runs the same validator on the server.

```text
Parse document and check output format for empty pipelines
    |
    +-- validatePipeline(steps) -- errors --> report all issues and stop
    |
    +-- resolve filter functions once and keep the checked steps
    +-- enumerate inputs and check output names
    |
    +-- return the handle and warnings in WASM or warnings on stderr in the CLI
    |
    +-- process each image with the same pipeline
```

The [WASM bridge](../../wasm/wasm_bridge.cpp) returns a pipeline handle
after checking all output names. The [scheduler](../../../frontend/src/engine/BatchScheduler.ts)
waits for the current result to reach OPFS before loading the next input.
If validation or processing fails, the browser retains the previous batch.

**Unknown parameter names** are errors by default. Process and the CLI
choose `PipelineValidator::UnknownParameter::Warn` so extra keys produce
a warning and are ignored. Unknown filters, invalid types and strict
violations always block the batch. For example, an even `blur.size`
now fails before the filter can round it up. Use 11 to reproduce the
previous result for size 10.

### What happens when someone publishes a preset?

```text
POST /api/publishPreset (authenticated)
    |
    +-- validateAndCreatePreset()       JSON text, at most 50 KiB
          |
          +-- validatePreset()          Node WASM, nonempty array
          |     +-- PipelineValidator   unknown parameters are errors
          |
          +-- errors  --> HTTP 400 with issues, no insertion
          +-- valid   --> check author, insertPreset(), HTTP 201
```

The [Fastify plugin](../../../backend/src/plugins/pipeline-validator.js) loads
one module when the preset routes start. The [Node bridge](../../wasm/validator_bridge.cpp)
parses the submitted steps and returns structured issues. Flex warnings
allow insertion and are included in the success response. Publish has
no image inputs, output format or statistics to validate.

Run `make wasm-validator` after changing the catalog or rules. This builds
`backend/src/wasm/validator.mjs` and `validator.wasm` together. Restart
Fastify to load them. The Node target defines `BATCHPIX_VALIDATOR_ONLY`.
[makeDescriptor()](registrations/registration.hpp) builds the same parameter
catalog and substitutes a function that throws if called. This keeps
pixel algorithms, codecs, threads and files out of the server module.
When adding a filter, use the same factory as the other descriptors.

### Why filters can trust a batch

Only `Pipeline` can create a [filterContext](../../include/filters/filter_context.hpp)
marked as validated. It owns the immutable JSON steps and pairs each one
with its registered function. Each call to `ctx.read(parameter)` still reads
the typed value or default. It skips `validateJson()` for a checked batch.

A direct C++ call such as `boxblurFilter(src, dst, {step, original})` has
no validated batch. In this case [FilterParameter::read()](../../include/registry/filter_parameter.hpp)
checks each supplied value against the same rule before conversion. The
standalone `processSingleImage()` entry point requires a `const Pipeline&`.

| Rule | Where the registry defines it | What the filter does |
|---|---|---|
| Positive integer stride | `parameters::stride` | Uses the immutable stride to compute dimensions. |
| Odd blur size from 1 through 255 | `parameters::blurSize` | Checks the limit before allocation. The kernel derives its size from the matrix. |
| Bayer levels from 1 to 8 | `parameters::bayerLevels` | Allocates the Bayer matrix. |
| Dithering depth of at least 2 | `parameters::depth` | All three dithering filters use the same quantization rule. |
| Threshold mode | `parameters::mode` | Selects absolute or magnitude processing. |
| Three RGB weights in [0, 1] | `parameters::alpha` | Reads the array without validating each channel again. |

**Cross-step validation.** The [blending registration](registrations/blending.cpp)
calls `requireOriginalSize()`. The validator tracks the first registered, valid
`stride` above 1 and rejects subsequent steps with that requirement. The error
identifies both steps. CLI, Process and Publish share this rule before reading
images, even for a 1 × 1 input that would happen to keep its size. Direct C++
calls still check actual dimensions.

To check an already parsed document, pass its array of steps to the validator.

```cpp
#include "validation/pipeline_validator.hpp"

const PipelineValidator validator(getFilterRegistry());
const auto result = validator.validatePipeline(document.at("pipeline"));
```

```text
validatePipeline(steps)
  |
  +-- validateStep(step)                 Is this a filter step?
        |
        +-- registry.getDescriptor()     Does the filter exist?
        +-- descriptor.findParam()       Does it accept this key?
        +-- parameter.validateJson()     Is the value valid?
              |
              +-- scalar --> validateScalarJson()
              |
              +-- array ---> check exact length
                               |
                               +-- validateScalarJson() for each item
```

For example, `"alpha": [1.00000001, 0, false]` produces two errors.
The validator compares numbers in double precision before narrowing to
float, so the small excess above 1 remains visible.

| Location | Finding |
|---|---|
| `alpha[0]` | The value exceeds the strict upper bound of 1. |
| `alpha[2]` | A boolean cannot serve as a numeric weight. |

Each issue records the step, filter, parameter, severity and message.
Steps start at 1. Step 0 refers to the steps container itself. Array
indices start at 0.

- **Strict bounds** produce errors. **Flex bounds** produce warnings.
  `result.isValid()` stays true when there are only warnings.
- Integer parity and allowed string values are enforced separately.
  The editor uses `step` for increments. The validator does not enforce
  it as an arithmetic rule.
- Omitted parameters are allowed. An empty array of steps also passes
  this check. The caller decides whether the operation allows it.

## How the browser builds the controls

The browser receives the descriptive part of the registry as JSON.
The callable functions stay inside the engine.

```text
C++    FilterRegistry::toJson()
             |
WASM   get_filter_registry_json()
             |
React  getFilterRegistry(engine)  -->  HelpModal
             |
             +-- createFilterStep()  -->  editable pipeline JSON
             +-- ParameterControl    -->  uiHint or type-based control
```

The [WASM bridge](../../wasm/wasm_bridge.cpp) exports the catalog.
[filterRegistry.ts](../../../frontend/src/filterRegistry.ts) caches it
per engine instance and copies array defaults when creating a step.

For `alpha`, the exported metadata includes these fields.

```json
{
  "name": "alpha",
  "uiHint": "auto",
  "type": "array",
  "defaultValue": [1, 1, 1],
  "restriction": {
    "length": 3,
    "labels": ["R", "G", "B"],
    "elementType": "float",
    "elementRestriction": { "mode": "strict", "min": 0, "max": 1 }
  }
}
```

[ParameterControl](../../../frontend/src/components/Pipeline/FriendlyEditor/ParameterControl.tsx)
uses the length, labels and element rule to build the three dials.
[HelpModal](../../../frontend/src/components/Modals/HelpModal/HelpModal.tsx)
uses the same fields to display `float[3]`, the default and the bounds.
Neither component needs to recognize the name `alpha`.

### Presentation hints

[FilterParameter<T>](../../include/registry/filter_parameter.hpp) accepts a fifth argument, `ParameterUI`. Its three fields are `hint` (default `UIHint::Auto`), `gradient` (ordered color stops) and `pairWith` (the other endpoint of a color pair). [Cloning and serialization](../../include/registry/filter_parameter.tpp) preserve the hint and export the relevant fields in the catalog. The filter reads the same typed values regardless of the control.

| Constructor argument | JSON hint | Friendly control |
|---|---|---|
| Omitted | `auto` | Infer from type and restriction |
| `{UIHint::Color}` | `color` | Linear RGB triplet with components in [0, 1] |
| `{UIHint::Color, {}, "highlights"}` | `color` | First endpoint of a pair. Set `pairWith` only here, naming the second color in this filter |
| `{UIHint::Point2D}` | `point2D` | Normalized float pair [x, y] in [0, 1], with the origin at the top left |
| `{UIHint::Seed}` | `seed` | Nonnegative integer with 0 reserved for random runs |
| `{UIHint::GradientSlider, {"#4285ff", "#ffffff", "#ff9933"}}` | `gradientSlider` | Bounded float with at least two `#RRGGBB` stops in `gradient`, from minimum to maximum |

Use Auto for RGB weights. Friendly falls back to its regular controls when hints are absent, unknown or incompatible. Test new hints in the cloned descriptor and in the browser with a pipeline that omits the parameter.

For example, [artistic.cpp](parameters/artistic.cpp) defines one center parameter for Vignette and Chromatic Aberration. Both [descriptors](registrations/artistic.cpp) clone it.

```cpp
const FilterParameter<Point> effectCenter(
    "center", Point{0.5f, 0.5f}, "Relative center from the top left.",
    ArrayRestriction<float, 2>(FloatRestriction(RestrictionMode::Strict, 0, 1), {"X", "Y"}),
    {UIHint::Point2D});
```

The constructor checks the C++ types for the explicit hints. It also rejects malformed gradient stops and self-pairing. Friendly checks the array shape, element bounds and current value before rendering [Point2DControl](../../../frontend/src/components/Pipeline/FriendlyEditor/controls/Point2DControl.tsx). Dragging the pad a quarter of the way across and halfway down produces this step when the other parameters are omitted.

```json
{"filter":"vignette","params":{"center":[0.25,0.5]}}
```

The same coordinates apply to every image in the batch. Each filter maps them to that image’s dimensions. Neither the preset nor the CLI needs to know how the user selected them.

For Duotone, `shadows` declares `pairWith` and `highlights` uses a plain color hint. [FriendlyEditor](../../../frontend/src/components/Pipeline/FriendlyEditor/FriendlyEditor.tsx) resolves the second parameter in the same card and swaps both linear RGB arrays in one edit. The color picker uses gamma 2.2 for display. Opening a preset leaves its original precision intact.

## Adding a filter

1. **Write the operation.** Implement the [BasicFilter](../../include/filters/basic_filter.hpp)
   signature. Read the current image from the source and write the result
   to the destination.
2. **Define its inputs.** Declare each new parameter in
   [parameters.hpp](../../include/registry/parameters.hpp) and define it
   in the appropriate [parameter file](parameters/). Reuse a definition when the name,
   meaning, default, rules and presentation match. Pick an existing [presentation hint](#presentation-hints) when the type alone cannot describe the control. Sharpen and Floyd-Steinberg both use
   the name `amount`, but their bounds differ, so they have separate definitions.
3. **Read the step.** Use `ctx.read(parameter)` in the filter.
   For a fixed vector of scalars, pair `std::array<T, N>` with
   `ArrayRestriction<T, N>`.
4. **Register the operation.** In the corresponding [family registration](registrations/),
   create a descriptor with a stable JSON ID and a readable display name, assign its category, add the parameter clones
   and call `addDescriptor()`. The ID becomes part of saved pipelines. For a new family, declare its registration function in [registration.hpp](registrations/registration.hpp) and call it from [initFilterRegistry()](init_filter_registry.cpp).
5. **Test the contract.** Extend [registry_validation_test.cpp](../../tests/registry/registry_validation_test.cpp).
   Compare pixels with omitted and explicit defaults, then test invalid
   types and boundary values. Choose inputs that make a changed default visible.
6. **Refresh the browser build.** Follow the [WASM build instructions](../../../ARCHITECTURE.md).
   Verify the new filter in Friendly and Help, and inspect the JSON it generates.
   For a new hint, update the [TypeScript catalog](../../../frontend/src/filterRegistry.ts) and [control selection](../../../frontend/src/components/Pipeline/FriendlyEditor/ParameterControl.tsx). Cover both [descriptor cloning](../../tests/filters/catalog_test.cpp) and [browser behavior](../../../frontend/tests/browser/filterCategories.cjs), including fallback and a JSON round trip.
