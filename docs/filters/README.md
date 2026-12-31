# Batchpix filter guide

Start with one image. Pick a filter in **Friendly**, click **+ Add filter**, then **Preview** to see a temporary result for the selected image or **Process** to process the entire batch. For automatic updates, select **Live Preview** to refresh the temporary preview after edits or when switching images, or select **Auto Process** to process the entire batch after edits. Turn on the switch to enable the selected mode. Previews are excluded from downloads; batch results are available for export. See [Preview and Process](../../README.md#preview-and-process) for details.

**Help** accepts the visible label and the case-sensitive JSON identifier. Paste any complete example below into **JSON** and switch back to Friendly to explore its controls.

| I want to… | Start here |
|---|---|
| Change brightness, make a negative or tint a photo | [Color & Tone](#color--tone) |
| Soften texture, simulate motion or bring out detail | [Blur & Sharpen](#blur--sharpen) |
| Extract contours or see both sides of an edge | [Edge Detection](#edge-detection) |
| Produce two tones, regular dots or irregular stippling | [Dithering & Quantization](#dithering--quantization) |
| Create a mosaic or give contours relief | [Artistic Effects](#artistic-effects) |
| Reverse left and right | [Transform](#transform) |
| Reduce an effect separately for each color channel | [Blending](#blending) |
| Understand image dimensions, borders, clipping or performance | [Shared controls](#shared-controls) |

## Transparency

PNG keeps the alpha channel. JPEG and PPM use **Config → Background color**. Flip always moves the silhouette with the colors. By default, filters preserve opacity at each sampled position, including the center of each stride window. The following switches start off and have no effect on opaque inputs.

| Filters | Switch | What changes when enabled |
|---|---|---|
| Box Blur, Gaussian Blur, Motion Blur | `blurAlpha` | Spread opacity with the same kernel as the color. This softens the silhouette or extends a motion trail. |
| Median | `filterAlpha` | Take the median opacity in the window, including zeros. This can fill small holes or remove fine lines. |
| Pixelate | `pixelateAlpha` | Give every pixel in the block the mean coverage. Partial blocks use their actual area. |
| Bloom | `extendAlpha` | Let bright highlights create visible glow outside the cutout. |
| Chromatic Aberration | `extendAlpha` | Let the shifted red and blue channels extend the silhouette. |
| Sobel, including Scharr, and Laplacian of Gaussian | `includeAlphaEdges` | Detect changes in opacity as well as color. The output keeps its original coverage, so only the visible side of a contour shows. |

Try this with a transparent PNG. Toggle **blurAlpha** to compare a sharp silhouette with a soft one.

```json
{"pipeline":[{"filter":"gaussianBlur","params":{"size":13,"sigma":2,"blurAlpha":true}}],"output_extension":"png"}
```

Blurs, Median and Pixelate use opacity to weight color even with the switches off. The constant border mode samples opaque black outside the canvas. Use clamp, mirror or wrap to avoid adding black there. Effects stay within the existing canvas.

## Reading the examples

Each step receives the previous result. The engine keeps a copy of the original for blending. It represents red, green and blue as floating-point values in approximately linear light. Input levels normally run from 0 to 1. A gray value of 128 in an 8-bit file becomes about 0.22 after the input gamma conversion. This matters when choosing a threshold.

The registry supplies omitted parameters. **Strict** constraints reject invalid values. **Flex** bounds give warnings and allow values beyond the suggested range. A filter can still clip its output. The examples below are starting points. For comparisons keep the input, dimensions and output format fixed. Use PNG to inspect small patterns without JPEG artifacts.

## Color & Tone

### Black & White · `bnw`

Produces continuous shades of gray using `Y = 0.299R + 0.587G + 0.114B` on the working channels. All three output channels equal Y. Green contributes more than red or blue. No controls. Put this before dithering to keep the pattern monochrome.

```json
{"pipeline":[{"filter":"bnw"}]}
```

### Invert · `invert`

Replaces each channel x with `1 − x`. With the engine’s gamma conversion, a midtone can look brighter than a negative made directly from byte values. No controls. Put Invert after Threshold to exchange black and white.

```json
{"pipeline":[{"filter":"threshold","params":{"threshold":0.22}},{"filter":"invert"}]}
```

### Linear Adjustment · `linearAdjustment`

Applies `clamp(x × scale + offset, 0, 1)` per channel. Defaults 1 and 0 leave in-range input unchanged. Raising `scale` stretches differences and can lose highlights. A positive `offset` lifts black. To increase contrast around a fixed pivot p, set `offset = p × (1 − scale)`. The example keeps 0.25 unchanged. Once clipped here, a later inverse adjustment cannot recover lost detail.

```json
{"pipeline":[{"filter":"linearAdjustment","params":{"scale":1.2,"offset":-0.05}}]}
```

### Sepia · `sepia`

Mix the input of this step with a warm, clipped RGB matrix result. `amount` ranges from 0 (unchanged) to 1 (full sepia, default). Earlier edits stay in the mix. Alpha Blending instead uses the original file.

```json
{"pipeline":[{"filter":"sepia","params":{"amount":0.4}}]}
```

### Saturation · `saturation`

Set `amount` from 0 to 3. Zero matches Black & White. The default 1 keeps the input. Each channel moves away from or toward the same weighted gray as Black & White. Try 0.6 for muted colors. Above 1, strong colors may go outside [0, 1] and clip on export.

```json
{"pipeline":[{"filter":"saturation","params":{"amount":1.25}}]}
```

### Gamma · `gamma`

Set `gamma` from 0.1 to 5. The default 1 is neutral. Each channel becomes `sign(x) × |x|^(1/gamma)`. Values above 1 lift midtones and values below 1 darken them. For example, gamma 2 lifts 0.25 to 0.5 in working space. The usual input and export conversions still apply.

```json
{"pipeline":[{"filter":"gamma","params":{"gamma":1.2}}]}
```

### White Balance · `whiteBalance`

Use the colored sliders or enter exact values. Click ↺ to reset one control. Both controls run from −1 to 1 and default to 0. Increase `temperature` for warmer colors and decrease it for cooler colors. Positive `tint` adds magenta, negative adds green. These are relative adjustments in linear RGB. They have no Kelvin calibration. Start with a neutral gray object and adjust in small increments. Strong corrections can push highlights above 1.

```json
{"pipeline":[{"filter":"whiteBalance","params":{"temperature":0.2,"tint":-0.05}}]}
```

## Blur & Sharpen

Box Blur, Gaussian Blur, Motion Blur and Sharpen also accept the five [shared convolution controls](#shared-controls).

### Box Blur · `blur`

Each pixel receives the mean of a square neighborhood. `size` is an odd integer from 1 to 255, default 3. Try 1 to inspect only the shared controls, 3 for slight smoothing or 9 to soften texture. A 9 × 9 window covers 81 samples. The same window has a smaller visual footprint on a larger image.

```json
{"pipeline":[{"filter":"blur","params":{"size":9,"border":"mirror"}}]}
```

### Gaussian Blur · `gaussianBlur`

Smooth with a normalized bell-shaped kernel. `size` is an odd pixel width from 1 to 255 (default 3). `sigma` is the standard deviation from 0.1 to 100 pixels (default 1). Try a width near `6 × sigma + 1` rounded to an odd integer. A small window cuts off the tails. With size 1 and default shared controls the input is unchanged. Kernels wider than 5 use two passes by default.

```json
{"pipeline":[{"filter":"gaussianBlur","params":{"size":13,"sigma":2}}]}
```

### Motion Blur · `motionblur`

Average a line of samples through each pixel. `size` is the odd length along the dominant axis (1–255, default 5). `angle` runs clockwise from 0° to 180°. The default 45° keeps the original top-left to bottom-right diagonal. Use 90° for vertical trails. Intermediate angles interpolate neighboring samples.

```json
{"pipeline":[{"filter":"motionblur","params":{"size":15,"angle":30}}]}
```

### Sharpen · `sharpen`

Adds `amount × (4 × center − north − south − east − west)` to the center. Default `amount` is 1. Try 0.25 on a photo and compare with 0. Look for bright outlines beside dark objects and amplified noise in flat skies. Reduce the amount if either dominates. The suggested minimum is 0.

```json
{"pipeline":[{"filter":"sharpen","params":{"amount":0.25}}]}
```

### Unsharp Mask · `unsharpMask`

Subtract a Gaussian blur and add the detail back to the input. The odd `size` (1–255, default 7) and `sigma` (0.1–100, default 1) define the blur. `amount` (0–5, default 1) scales the detail. Only channel differences above `threshold` (0–1, default 0) are sharpened. Increase it to avoid amplifying fine noise.

```json
{"pipeline":[{"filter":"unsharpMask","params":{"size":7,"sigma":1,"amount":0.8,"threshold":0.02}}]}
```

### Median · `median`

Replace each channel with its median in an odd window (`size` 1–15, default 3). Try 3 on isolated bright or dark spots. The [border](#border-examples) default is `clamp`. A larger window removes more texture and takes longer.

```json
{"pipeline":[{"filter":"median","params":{"size":3,"border":"mirror"}}]}
```

## Edge Detection

### Sobel · `sobel`

Computes horizontal and vertical responses with two 3 × 3 kernels. Bright lines indicate strong changes. Flat regions give black with zero offset. `greyscale: true` first converts to brightness. Set it to false to detect edges separately in R, G and B. `scharr: false` uses Sobel weights. Turning it on changes the weights to Scharr.

The [shared controls](#shared-controls) apply to each axis before magnitude. For raw responses X and Y, the result per channel is `sqrt((scale × X + offset)² + (scale × Y + offset)²)`. A nonzero offset therefore brightens even flat areas. With zero offset, a full black-to-white vertical step gives a peak of 4 for Sobel and 16 for Scharr at unit scale. Try 0.25 and 0.0625 respectively. Those starting values match that step, not every edge orientation.

```json
{"pipeline":[{"filter":"blur","params":{"size":3}},{"filter":"sobel","params":{"greyscale":true,"scharr":false,"scale":0.25,"offset":0}}]}
```

### Laplacian of Gaussian · `lofg`

A fixed 5 × 5 kernel with center weight 16 and zero total weight produces a signed response. With the default settings, flat areas are near zero. Older builds used a center weight of 12, so existing presets using `lofg` may look different. The negative side of an edge can disappear when exported. To see both signs, reduce `scale` and move zero to a visible gray with `offset`. To isolate both signs with Threshold, use magnitude mode with `center` equal to that offset.

```json
{"pipeline":[{"filter":"lofg","params":{"scale":0.1,"offset":0.5}}]}
```

## Dithering & Quantization

### Threshold · `threshold`

Computes the same Y as Black & White. In `absolute` mode (default), the test is `Y > threshold`. In `magnitude` mode it is `abs(Y − center) > threshold`. Equality goes to `minVal`. The output is `maxVal` (default 1) when the test passes and `minVal` (default 0) otherwise, on all channels.

The default cutoff is 0.5, with suggested range 0 to 1. Lowering it passes more pixels. `center` defaults to `0.5^(1/2.2) ≈ 0.73` and only affects magnitude mode. Here values below 0.3 or above 0.7 pass, leaving a dark middle band.

```json
{"pipeline":[{"filter":"threshold","params":{"mode":"magnitude","center":0.5,"threshold":0.2,"minVal":0,"maxVal":1}}]}
```

### Controls shared by Bayer, Floyd-Steinberg and Atkinson

| Control | Default | How to choose |
|---|---|---|
| `depth` | 2 | Integer levels per channel, minimum 2. With grayscale input, 4 gives up to four tones. With RGB input, four levels per channel permit up to 64 combinations within the normal range. |
| `perceptual` | true | Applies gamma encoding before quantization and converts back afterward. This places more steps in dark regions of linear light. Turn off to space levels uniformly in linear light. |
| `domain` | `clamp` | Limits values to [0, 1] before and after dithering. `raw` skips both limits. With `raw` and `perceptual` enabled, both gamma passes apply the power to the absolute value and restore the sign. Negative edge responses stay finite. |

### Bayer Dithering · `bayerDithering`

Compares each channel’s fractional position between levels with a threshold from a repeating square matrix. Change `depth` for the palette and `levels` for the pattern. Matrix sides have `2^levels` entries. The default 2 gives 4 × 4. Try 3 for 8 × 8. The accepted range is 1 through 8. Each increment quadruples matrix storage. Inspect at actual size to avoid resampling the dots.

```json
{"pipeline":[{"filter":"bnw"},{"filter":"bayerDithering","params":{"depth":4,"levels":3}}],"output_extension":"png"}
```

### Floyd-Steinberg Dithering · `FSDithering`

Rounds each channel to the nearest level, then passes its error to unprocessed neighbors. For left-to-right rows the weights are 7/16 to the right, then 3/16, 5/16 and 1/16 across the next row. The direction reverses on alternate rows with `serpentine: true` (default). Compare with false to see directional streaks.

`amount` ranges from 0 (plain rounding) to 1 (default, full diffusion). `noise` defaults to 0. A value of 0.1 randomly scales each pixel’s outgoing error by a factor between 0.9 and 1.1. This has no effect at zero amount. Keep `noise` between 0 and 1. Larger values can reverse the direction of the error and trigger a warning.

In Friendly, choose **Random** or **Fixed**. The die picks a different fixed seed. Film Grain and Atkinson use the same control.

With noise enabled, omit `seed` or set it to 0 for fresh noise each run. Choose an integer from 1 to 2147483647 to repeat a pattern. The generator restarts for each image, so changing batch order does not change its output. Try the example twice with 42, then switch to 43. The seed has no effect when `noise` or `amount` is zero.

```json
{"pipeline":[{"filter":"bnw"},{"filter":"FSDithering","params":{"depth":4,"amount":1,"noise":0.1,"seed":42,"serpentine":true}}],"output_extension":"png"}
```

### Atkinson Dithering · `atkinson`

At full diffusion each of six neighbors receives one eighth of the error. The remaining quarter is discarded, giving more solid dark and light regions. Use the same controls and defaults as [Floyd-Steinberg](#floyd-steinberg-dithering--fsdithering), including `amount`, `noise`, `seed` and `serpentine`. Try Black & White before this step for a monochrome print.

```json
{"pipeline":[{"filter":"atkinson","params":{"depth":2,"serpentine":true}}]}
```

### Posterize · `posterize`

Round each RGB channel to the nearest of `depth` levels (integer, minimum and default 2). At depth 4, each channel has four choices, giving up to 64 colors. The input is clipped to [0, 1]. With `perceptual` enabled (default), rounding happens in gamma-encoded space. Turn it off for even spacing in linear light. Try Pixelate first for larger areas of flat color.

```json
{"pipeline":[{"filter":"posterize","params":{"depth":4,"perceptual":true}}]}
```

## Artistic Effects

### Retro Console · `retroConsole`

![Six Retro Console presets applied to the same Perito Moreno photograph](../images/retro-console.png)

Open **Presets → Built-in** and search **Retro Console**. Each preset combines a palette with a block size, contrast and ordered dithering. These are original interpretations of vintage displays. The output retains the input dimensions.

| Palette | Colors | Look |
|---|---:|---|
| Pocket Green | 4 | Dark green shadows and yellow-green LCD highlights |
| Pocket Silver | 4 | Graphite and pale gray handheld display |
| Virtual Red | 4 | Glowing reds on black |
| Pocket Color | 12 | Pastel handheld sprites |
| Cartridge 8 | 16 | Strong primary colors and dark outlines |
| Arcade 16 | 32 | Violet shadows, cyan and warm highlights |

```json
{"pipeline":[{"filter":"retroConsole","params":{"palette":"Pocket Green","size":8,"dither":0.74,"contrast":1.15}}]}
```

Try `size` equal to the image width divided by 160, rounded to a positive integer. Use 1 for existing pixel art. Set `dither` to zero for flat bands or raise it to break up transitions. Lower `contrast` to recover detail. Each block averages linear color weighted by opacity. Enable `pixelateAlpha` to give the silhouette square edges too.

### CRT Screen · `crt`

Place after Retro Console for a tube display effect. Inspect at 100% zoom. `pitch` controls the line spacing in output pixels, `scanlines` controls the dark bands and `mask` dims two of the three RGB channels in each column. Set both strengths to zero for an unchanged image.

```json
{"pipeline":[{"filter":"retroConsole","params":{"palette":"Arcade 16","size":4}},{"filter":"crt","params":{"pitch":4,"scanlines":0.35,"mask":0.15}}]}
```

The Virtual Red, Cartridge 8 and Arcade 16 presets include CRT Screen. Remove that step to keep the exact palette without display shading.

### Emboss · `emboss`

A fixed 3 × 3 kernel emphasizes one diagonal with highlights and shadows. Its weights sum to 1, so a uniform input stays uniform away from borders. Try lowering the scale to tame strong edges and adding an offset to lighten the result. Apply Black & White first to remove colored fringes.

```json
{"pipeline":[{"filter":"bnw"},{"filter":"emboss","params":{"scale":0.5,"offset":0.2}}]}
```

### Pixelate · `pixelate`

Each square block takes the average RGB color of its pixels in linear light. `size` is the block side from 1 to 4096 pixels (default 8). Partial blocks at the right and bottom use only the pixels present. The output keeps the original dimensions. Size 1 preserves the input.

```json
{"pipeline":[{"filter":"pixelate","params":{"size":12}}]}
```

### Vignette · `vignette`

In Friendly, drag the point on the center pad or enter X and Y directly. Arrow keys move by 0.01 and Shift reduces the step to 0.001. Double-click, press Home or use ↺ to reset. Chromatic Aberration uses the same pad. Each image in the batch uses the same relative position.

Positive `amount` darkens edges and negative values brighten them (−1 to 1, default 0.75). The center is [x, y] from the top left in normalized coordinates, default [0.5, 0.5]. `radius` sets where shading starts and `softness` sets the width of the fade. Both run from 0 to 2 in half-diagonals, defaulting to 0.25 and 0.45. Zero softness creates a hard edge.

```json
{"pipeline":[{"filter":"vignette","params":{"amount":0.6,"center":[0.45,0.5],"radius":0.4,"softness":0.6}}]}
```

### Film Grain · `filmGrain`

Add uniform noise in gamma-encoded space, clip to [0, 1] and return to linear light. `amount` (0–1, default 0.05) sets the maximum deviation. Zero bypasses the effect. `monochrome` (default true) shares a sample across channels. The default `seed` of 1 keeps grain repeatable. Use any positive integer for a fixed pattern or 0 for fresh grain each run.

```json
{"pipeline":[{"filter":"filmGrain","params":{"amount":0.04,"seed":42,"monochrome":true}}]}
```

### Duotone · `duotone`

Click a swatch or enter a six-digit HEX color starting with #. **Swap colors** exchanges both endpoints. Friendly converts display colors to linear RGB with gamma 2.2 and preserves untouched values.

Interpolate by weighted gray between `shadows` (default [0.02, 0.05, 0.2]) and `highlights` (default [1, 0.65, 0.1]). Both use linear RGB components in [0, 1]. Adjust `amount` from 0 (input) to 1 (full mapping, default).

```json
{"pipeline":[{"filter":"duotone","params":{"shadows":[0.02,0.05,0.2],"highlights":[1,0.65,0.1],"amount":0.9}}]}
```

### Chromatic Aberration · `chromaticAberration`

Shift red and blue in opposite directions while keeping green fixed. `amount` is the shift in pixels at half a diagonal from the center (−100 to 100, default 4). Negative values reverse the channels. `center` uses the same normalized [x, y] coordinates as Vignette. Fractional samples are interpolated and edges are clamped.

```json
{"pipeline":[{"filter":"chromaticAberration","params":{"amount":5,"center":[0.5,0.5]}}]}
```

### Bloom · `bloom`

Extract the brightness above `threshold` (0–1, default 0.25), blur that light and add it back. `size` and `sigma` follow Unsharp Mask, with defaults 41 and 7. `amount` (0–5, default 2) scales the glow. Strong highlights can clip on export.

```json
{"pipeline":[{"filter":"bloom","params":{"size":41,"sigma":7,"threshold":0.25,"amount":2}}]}
```

### Halftone · `halftone`

A rotated grid samples brightness at each cell center. Dark samples produce larger black dots on white. `size` sets spacing in pixels (2–256, default 8) and `angle` rotates the grid clockwise (0–180°, default 45°). Inspect at actual size. Try a light blur first to soften fine detail.

```json
{"pipeline":[{"filter":"halftone","params":{"size":10,"angle":30}}]}
```

## Transform

### Flip · `mirror`

Choose **Transform → Flip**. The optional `direction` accepts two values.

- `horizontal` (default) swaps left and right. Text reads backwards.
- `vertical` swaps top and bottom. The sky moves below the horizon.

Both preserve dimensions and keep the center column or row in place on odd sizes. Apply the same direction twice to restore the input. Combine one of each for a 180° rotation. The `mirror` border strategy is independent of this filter.

Existing pipelines with just `{"filter":"mirror"}` still flip horizontally. For a vertical flip use

```json
{"pipeline":[{"filter":"mirror","params":{"direction":"vertical"}}]}
```

## Blending

### Alpha Blending · `alphaBlending`

For each channel the result is `clamp(alpha × current + (1 − alpha) × original, 0, 1)`. The original is the input to the **whole pipeline**. A blend in the first position normally has no visible effect. In a longer pipeline it can bring back color removed by earlier steps.

`alpha` requires three RGB weights from 0 to 1. The default `[1,1,1]` keeps the current result. `[0,0,0]` restores the original RGB at each coordinate while keeping the current opacity. After Flip or an effect that extends the silhouette, this can reveal colors that were hidden in the original. `[1,0,0]` takes red from the current result and green and blue from the original. Equal weights of 0.5 give a halfway mix in working space. Validation rejects Alpha Blending after a convolution with `stride` above 1. Move the blend before downsampling or set all earlier strides to 1.

```json
{"pipeline":[{"filter":"blur","params":{"size":9}},{"filter":"alphaBlending","params":{"alpha":[0.5,0.5,0.5]}}]}
```

## Shared controls

Box Blur, Gaussian Blur, Motion Blur, Sharpen, Emboss, Laplacian of Gaussian and Sobel share the following [convolution configuration](../../engine/src/filters/operations/convolution.cpp).

| Parameter | Default | Behavior |
|---|---|---|
| `stride` | 1 | Positive integer step in both axes. Output length per axis is `floor((length − 1) / stride) + 1`. A 1001 × 601 image with stride 2 becomes 501 × 301. Sampling can introduce aliasing. |
| `scale` | 1 | Multiplies each weighted sum. Reduce it to fit strong responses into the display range. |
| `offset` | 0 | Added after scaling. For signed responses it can shift zero to gray. Sobel applies it to each axis separately. |
| `border` | `clamp` | Supplies missing neighbors when the kernel crosses the frame. See the examples below. |
| `splitKernelEnabled` | true | Allows two one-dimensional passes when the kernel is rank one and wider than 5. Useful for Box Blur and Gaussian Blur from size 7. Requires a full-size temporary image. Turn off to compare performance. |

A dense direct k × k kernel visits k² positions for each output pixel. With stride 1 a separable kernel visits 2k positions across both passes. At stride greater than 1 the first pass still runs at full resolution. The second pass applies stride, scale and offset. Floating-point rounding can differ between paths.

### Border examples

For the row `A B C`, the two extra samples on each side are defined by [pixel_operations.tpp](../../engine/include/core/pixel_operations.tpp).

| Strategy | Left | Image | Right | Typical use |
|---|---|---|---|---|
| `clamp` | A A | A B C | C C | Extend the nearest edge color. |
| `mirror` | C B | A B C | B A | Reflect without repeating the endpoints. |
| `wrap` | B C | A B C | A B | Join opposite sides of a tile. |
| `constant` | 0 0 | A B C | 0 0 | Surround with black. A blur can darken the frame. |

## Source map

- [Registered filters and controls](../../engine/src/registry/init_filter_registry.cpp) and [typed defaults and restrictions](../../engine/src/registry/parameters/)
- [Point transforms](../../engine/src/filters/operations/point_transform.cpp), [blending](../../engine/src/filters/blending/alpha_blending.cpp), [Sobel](../../engine/src/filters/edges/sobel.cpp) and [dithering](../../engine/src/filters/dithering/)
- [Registry and validation walkthrough](../../engine/src/registry/REGISTRY.md) and [pipeline execution](../../engine/src/pipeline/pipeline.cpp)

