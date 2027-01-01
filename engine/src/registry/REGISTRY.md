# The Batchpix filter registry

How does Batchpix know which C++ function to call when a pipeline says
`"filter": "duotone"`? How does the browser know to draw color pickers?

Both answers come from the **filter registry**. It holds one entry per
filter. Each entry pairs a callable C++ function with a description of
the inputs that function accepts.

```text
                       Filter registry
                              |
                getDescriptor("duotone")
                              |
                       FilterDescriptor
                      /                \
              filterFunction()       parameters()
                     |                    |
              duotoneFilter()        shadows, float[3]
                     |                /           \
              process pixels    validateJson()    toJson()
                                     |                |
                                report issues    Friendly + Help
```

The registry serves three callers. The executor asks **what to run**,
the validator asks **which inputs are valid**, and the browser asks
**what to show**. Each caller uses a different part of the same entry.

## Follow one filter from JSON to pixels

Suppose you invert a photo and then give its shadows a blue tint.

```json
{
  "pipeline": [
    { "filter": "invert" },
    { "filter": "duotone", "params": { "shadows": [0, 0, 0.2] } }
  ]
}
```

[batchPipelineViaJson()](../pipeline/batch.cpp) constructs a
`Pipeline` once for the batch. It checks the steps against the
registry and resolves the functions for `invert` and `duotone`.
For each image, `processSingleImage()` calls `Pipeline::apply()`.
Each function receives the current image, a destination and a context
containing the checked step. The output of Invert becomes the input to
Duotone. Duotone maps dark pixels toward the specified shadow color and
bright pixels toward the default highlight color.

Each step accepts an optional boolean `enabled` alongside `filter` and
`params`. It defaults to `true`. For example, `{"filter":"invert","enabled":false}`
keeps Invert in the recipe while sending the input directly to Duotone.
Disabled steps still undergo validation and preparation. During execution,
`Pipeline::apply()` skips them before creating a destination image.

## Image-relative lengths

Pixelate block size, CRT scanline pitch, and Bayer and Halftone spacing accept
whole pixels (`8` or `{"value":8,"unit":"px"}`) or a positive percentage.
Use the same length in Pixelate and Bayer for aligned blocks on each image.

```json
{
  "pipeline": [
    {"filter":"pixelate","params":{"size":{"value":1.5,"unit":"percentMin"}}},
    {"filter":"threshold","params":{"dithering":{"type":"bayer","params":{
      "size":{"value":1.5,"unit":"percentMin"}
    }}}}
  ]
}
```

The five percentage units use the shorter side (`percentMin`), longer side
(`percentMax`), width (`percentWidth`), height (`percentHeight`) or diagonal
(`percentDiagonal`) of the input to that step. A value of 1.5 means 1.5%.

| Parameter | Effective pixels |
|---|---|
| Pixelate size and Bayer cell size | 1–4096, nearest integer |
| Halftone spacing and CRT pitch | 2–256 and 2–32 respectively, nearest integer |
| Blur, Gaussian Blur, Motion Blur, Unsharp Mask and Bloom size | 1–255, nearest odd integer |
| Median size | 1–15, nearest odd integer |
| Gaussian Blur, Unsharp Mask and Bloom sigma | 0.1–100, fractional |
| Chromatic Aberration amount | −100 to 100, fractional and signed |
| Convolution stride | Positive integer, nearest pixel |

Ties round up. Relative values are clamped to the pixel limits per image.
Explicit pixels must already satisfy the limits and oddness constraints.
Percentages must be positive except for chromatic aberration, where zero
disables the shift and negative values reverse it. A positive stride of
2 px changes a 1001 px input edge to 501 px. Downstream steps use 501 px
when converting percentages. Disabled steps never change dimensions.

Kernel width and sigma can use different units. To keep a similar Gaussian
profile across resolutions, scale both and allow about three standard
deviations on each side. The kernel limits still apply on large inputs.
Vignette radius and softness already use a fraction of the half-diagonal.
Effect centers are normalized coordinates. These controls retain their
existing units.

The registry exposes `FilterParameter<LengthValue>` with type `length` and
`restriction.units`. Keep the unresolved value in prepared plans and use
`Length` with the current image dimensions once per step, outside pixel loops.
Direct filters can use `ctx.resolve(parameter, src)`. Changing image selection
or processing another file in the batch never rewrites the recipe.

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
  +-- "duotone"        FilterDescriptor
  |                      +-- displayName: Duotone
  |                      +-- category: Artistic Effects
  |                      +-- function: duotoneFilter
  |                      +-- parameters: shadows, highlights, amount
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

For `shadows`, see [artistic.cpp](parameters/artistic.cpp). Its type is
`RGB`, an alias for `std::array<float, 3>`. Each component must be between
0 and 1. The default is a dark blue in linear RGB.

Two pieces of code use this definition.

```text
                    parameters::shadows
                     /              \
              clone()                ctx.read(parameter)
                 |                         |
         descriptor copy           Is shadows present?
                 |                   /           \
       exported default            yes            no
                 |                  |              |
         new editor step      read supplied RGB  [0.02, 0.05, 0.2]
```

- **Registration.** `d->addParam(parameters::shadows.clone())` gives the
  descriptor its own copy. The editor receives the default when it
  requests the catalog.
- **Execution.** `ctx.read(parameters::shadows)` returns the supplied
  array or the default. Reading the step leaves its JSON unchanged.

A change to the default affects new editor steps and saved steps that
omit the parameter. A saved step with an explicit value keeps that value.

**Convolution filters** share five defaults through
[convolutionConfig](../../include/filters/operations/convolution.hpp). The definitions in
[convolution.cpp](parameters/convolution.cpp) take their defaults from that structure.
[makeConvolutionalParams()](init_filter_registry.cpp) clones those definitions
for each descriptor. At execution, the [configuration constructor](../filters/operations/convolution.cpp)
reads them through the context. The stride is immutable after construction.

## Groups and selectors

[ParameterGroup](../../include/registry/parameter_group.hpp) stores named fields and rejects duplicate names. A filter can reuse field definitions in three ways.

- `addSection` exports a list of field names for display and registers the fields directly on the filter. A convolution still reads `params.stride`.
- `GroupParameter` owns a nested object. For example, `ctx.read(parameters::outputRange).read(parameters::minVal)` reads `params.outputRange.minVal` or its default.
- `SelectorParameter` owns one active option. Every option has a unique identifier and an independent group. The selector default must be registered. A supplied selector requires a string `type` and accepts an optional `params` object. Only fields from the selected option are valid.

```json
{"filter":"threshold","params":{"mode":{"type":"magnitude","params":{"center":0.4}},"outputRange":{"minVal":0.1,"maxVal":0.9}}}
```

Groups, options and individual values may be omitted to use their registered defaults. Unknown fields inside composite objects are errors in Process, CLI and Publish. Validation reports the complete path such as `mode.params.center`. Views returned by the context borrow the step and should only be used while it is alive.

Friendly renders groups inline or with `UIHint::Collapsible`. Selectors use a dropdown by default, `UIHint::Segmented` for short choices or `UIHint::Toggle` for exactly two options (off first, on second). Each card keeps inactive drafts locally. Resetting the card discards them. [Help](../../../frontend/src/components/Modals/HelpModal/HelpModal.tsx) displays all options and copies only the default selection.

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

A direct C++ call such as `boxblurFilter(src, dst, {step})` has
no validated batch. In this case [FilterParameter::read()](../../include/registry/filter_parameter.hpp)
checks each supplied value against the same rule before conversion. The
standalone `processSingleImage()` entry point requires a `const Pipeline&`.

| Rule | Where the registry defines it | What the filter does |
|---|---|---|
| Positive integer stride | `parameters::stride` | Uses the immutable stride to compute dimensions. |
| Odd blur size from 1 through 255 | `parameters::blurSize` | Checks the limit before allocation. The kernel derives its size from the matrix. |
| Increasing levels | `parameters::customLevels` | Custom Posterize uses at least two strictly increasing floats in [0,1]. |
| Bayer levels from 1 to 8 | `parameters::bayerLevels` | Allocates the Bayer matrix. |
| Uniform depth of at least 2 | `parameters::depth` | Uniform Posterize uses this value for every dithering strategy. |
| Threshold mode | `parameters::mode` | Selects absolute or magnitude processing. |
| Three RGB components in [0, 1] | `parameters::shadows` | Reads the array without validating each channel again. |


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
              +-- array ---> check fixed length or dynamic bounds
                               |
                               +-- validateValue() recursively for each item
```

Both `std::array<T,N>` and `std::vector<T>` export type `array`. The former declares `length`. The latter declares `minLength` and an optional `maxLength`. Each nesting level carries its own element restriction. A gradient stop requires exactly two fields, `position` and `color`. Adjacent positions must remain distinct and increasing after float conversion. Nested errors retain the full path, for example `gradient[2].color[1]`.

Once validation succeeds, a descriptor can prepare an immutable callable for the batch. Palette Mapping converts its swatches once. Gradient Map uses binary search for up to eight stops. Larger gradients index 4096 intervals and search only the stops inside the current interval. The index never rounds the input brightness or samples the output color.

For example, `"shadows": [1.00000001, 0, false]` produces two errors.
The validator compares numbers in double precision before narrowing to
float, so the small excess above 1 remains visible.

| Location | Finding |
|---|---|
| `shadows[0]` | The value exceeds the strict upper bound of 1. |
| `shadows[2]` | A boolean cannot serve as a numeric component. |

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

For Duotone, the registry exports `shadows` as an array of three floats
with R, G and B labels and strict bounds from 0 to 1.
[ParameterControl](../../../frontend/src/components/Pipeline/FriendlyEditor/ParameterControl.tsx)
uses the color hint to render a picker.
[HelpModal](../../../frontend/src/components/Modals/HelpModal/HelpModal.tsx)
shows the array type, default and bounds.

### Presentation hints

[FilterParameter<T>](../../include/registry/filter_parameter.hpp) accepts a fifth argument, `ParameterUI`. Its three fields are `hint` (default `UIHint::Auto`), `gradient` (ordered color stops) and `pairWith` (the other endpoint of a color pair). [Cloning and serialization](../../include/registry/filter_parameter.tpp) preserve the hint and export the relevant fields in the catalog. The filter reads the same typed values regardless of the control.

| Constructor argument | JSON hint | Friendly control |
|---|---|---|
| Omitted | `auto` | Infer from type and restriction |
| `{UIHint::Color}` | `color` | Linear RGB triplet with components in [0, 1] |
| `{UIHint::Color, {}, "highlights"}` | `color` | First endpoint of a pair. Set `pairWith` only here, naming the second color in this filter |
| `{UIHint::Point2D}` | `point2D` | Normalized float pair [x, y] in [0, 1], with the origin at the top left |
| `{UIHint::Palette}` | `palette` | Editable vector of linear RGB triplets |
| `{UIHint::GradientEditor}` | `gradientEditor` | Movable stops with positions and linear RGB colors |
| `{UIHint::Seed}` | `seed` | Nonnegative integer with 0 reserved for random runs |
| `{UIHint::GradientSlider, {"#4285ff", "#ffffff", "#ff9933"}}` | `gradientSlider` | Bounded float with at least two `#RRGGBB` stops in `gradient`, from minimum to maximum |

Use Auto for RGB components. Friendly falls back to its regular controls when hints are absent, unknown or incompatible. Test new hints in the cloned descriptor and in the browser with a pipeline that omits the parameter.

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
