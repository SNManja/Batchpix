#include "registry/parameters.hpp"
#include "filters/color.hpp"
#include "filters/dithering.hpp"
#include "filters/operations/convolution.hpp"

namespace parameters {
const convolutionConfig defaults{};
const FilterParameter<int> stride(
    "stride", defaults.stride,
    "Distance in pixels between samples on both axes. Use 1 to keep dimensions. With 2, a 1001-pixel edge becomes 501 pixels.",
    IntRestriction(RestrictionMode::Strict, kMinStride));
const FilterParameter<float> scale(
    "scale", defaults.scale,
    "Multiply the weighted sum before adding offset. Reduce it if highlights clip. Sobel applies this to both gradients.",
    FloatRestriction(RestrictionMode::Flex));
const FilterParameter<float> offset(
    "offset", defaults.offset,
    "Add a constant after scaling. Use a positive value to display negative responses. For Sobel, keep 0 for black flat areas.",
    FloatRestriction(RestrictionMode::Flex));
const FilterParameter<std::string> border(
    "border", defaults.borderStrategy,
    "Outside the frame, clamp repeats the nearest pixel, mirror reflects, wrap samples the opposite side and constant uses black.",
    StringRestriction(RestrictionMode::Strict, {"clamp", "wrap", "mirror", "constant"}));
const FilterParameter<bool> splitKernelEnabled(
    "splitKernelEnabled", defaults.splitKernelEnabled,
    "Allow two passes for separable kernels wider than 5 pixels. Try this with large box blurs to reduce work at the cost of a temporary image.",
    BoolRestriction());

// Bound the quadratic allocation before constructing a user-supplied blur.
constexpr int kMaxBlurSize = 255;
const FilterParameter<int> blurSize(
    "size", 3, "Width and height of the square neighborhood in pixels. Try 3 for light smoothing or 9 for stronger blur. Use an odd size.",
    IntRestriction(RestrictionMode::Strict, 1, kMaxBlurSize, 2, true));

const FilterParameter<float> maxVal(
    "maxVal", 1.0f, "Output on all three channels when the test passes. Set this below minVal to reverse the tones.",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<float> minVal(
    "minVal", 0.0f, "Output on all three channels when the test fails, including an exact match with the cutoff.",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<float> thresholdValue(
    "threshold", 0.5f, "Cutoff in working intensity units. Lower it to send more pixels to maxVal. Try 0.25 for a brighter mask.",
    FloatRestriction(RestrictionMode::Flex, 0.0f, 1.0f));

const FilterParameter<std::string> flipDirection(
    "direction", "horizontal",
    "Horizontal swaps left and right. Vertical swaps top and bottom.",
    StringRestriction(RestrictionMode::Strict, {"horizontal", "vertical"}));
const FilterParameter<std::string> mode(
    "mode", "absolute", "Use absolute for brightness above the cutoff. Use magnitude to select values farther than the cutoff from center, in either direction.",
    StringRestriction(RestrictionMode::Strict, {"absolute", "magnitude"}));

const FilterParameter<float> center(
    "center", kDefaultThresholdCenter, "Reference brightness for magnitude mode only. With center 0.5 and threshold 0.2, values below 0.3 or above 0.7 pass.",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<float> sharpenAmount(
    "amount", 1.0f, "Strength of the detail boost. Start at 0.25 for subtle sharpening. Large values can exaggerate noise and create halos.",
    FloatRestriction(RestrictionMode::Flex, 0.0f));

const FilterParameter<float> linearScale(
    "scale", 1.0f, "Multiply each RGB value before adding offset. Try 0.8 to dim the image or 1.2 to brighten it. Bright areas can clip.",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<float> linearOffset(
    "offset", 0.0f, "Shift all channels after scaling. Try 0.05 to lift dark areas. Values outside 0 to 1 are clipped at this step.",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<RGB> alpha(
    "alpha", RGB{1, 1, 1}, "Weight of the current result per RGB channel. Use 0 for the original, 1 for the result or 0.5 for an equal mix.",
    ArrayRestriction<float, 3>(FloatRestriction(RestrictionMode::Strict, 0, 1), {"R", "G", "B"}));

const FilterParameter<bool> greyscale(
    "greyscale", true, "Detect brightness edges in grayscale. Turn off to detect changes in each RGB channel separately and keep colored edges.",
    BoolRestriction());

const FilterParameter<bool> scharr(
    "scharr", false, "Switch to stronger Scharr weights. Try reducing scale to one quarter of your Sobel setting for a similar response on straight edges.",
    BoolRestriction());

const FilterParameter<int> depth(
    "depth", 2, "Intensity levels per channel. Use 2 for strong contrast or 4 for more detail. Apply Black & White first for grayscale tones.",
    IntRestriction(RestrictionMode::Strict, 2));

const FilterParameter<bool> perceptual(
    "perceptual", true, "Quantize after gamma encoding to give dark tones finer spacing. Turn off for evenly spaced levels in linear light.",
    BoolRestriction());

const FilterParameter<float> diffusionAmount(
    "amount", 1.0f, "Fraction of the rounding error passed to neighbors. Use 0 for plain rounding or 1 for full diffusion.",
    FloatRestriction(RestrictionMode::Strict, 0.0f, 1.0f));

const FilterParameter<float> noise(
    "noise", 0.0f, "Vary the error sent to neighbors. Try 0.1 for a subtle irregular pattern. Zero disables randomness. Has no effect when amount is 0.",
    FloatRestriction(RestrictionMode::Flex, 0.0f));

const FilterParameter<bool> serpentine(
    "serpentine", true, "Alternate the scan direction on successive rows to reduce directional streaks. Turn off to scan every row from left to right.",
    BoolRestriction());

const FilterParameter<std::string> domain(
    "domain", "clamp", "Use clamp to limit values to 0 through 1 before and after dithering. Use raw to skip these limits for intermediate signals.",
    StringRestriction(RestrictionMode::Strict, {"clamp", "raw"}));

const FilterParameter<int> bayerLevels(
    "levels", kDefaultBayerLevels, "Controls pattern size, independently of depth. Level 2 uses a 4 x 4 matrix, level 3 uses 8 x 8. Each increment doubles the side length.",
    IntRestriction(RestrictionMode::Strict, kMinBayerLevels, kMaxBayerLevels));
} // namespace parameters
