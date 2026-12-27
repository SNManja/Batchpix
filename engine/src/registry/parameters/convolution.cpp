#include "registry/parameters.hpp"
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

const FilterParameter<float> sharpenAmount(
    "amount", 1.0f, "Strength of the detail boost. Start at 0.25 for subtle sharpening. Large values can exaggerate noise and create halos.",
    FloatRestriction(RestrictionMode::Flex, 0.0f));

const FilterParameter<bool> greyscale(
    "greyscale", true, "Detect brightness edges in grayscale. Turn off to detect changes in each RGB channel separately and keep colored edges.",
    BoolRestriction());

const FilterParameter<bool> scharr(
    "scharr", false, "Switch to stronger Scharr weights. Try reducing scale to one quarter of your Sobel setting for a similar response on straight edges.",
    BoolRestriction());

const FilterParameter<float> gaussianSigma(
    "sigma", 1.0f, "Standard deviation in pixels. Larger values spread the blur. Try size 13 with sigma 2 to cover three standard deviations per side.",
    FloatRestriction(RestrictionMode::Strict, 0.1, 100));

} // namespace parameters
