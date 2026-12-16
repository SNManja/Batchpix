#include "registry/parameters.hpp"
#include "filter.h"

namespace parameters {
const convolutionConfig defaults{};
const FilterParameter<int> stride(
    "stride", defaults.stride,
    "Step size of the filter. Changes image size when different to 1.",
    IntRestriction(RestrictionMode::Strict, kMinStride));
const FilterParameter<float> scale(
    "scale", defaults.scale,
    "Scaling factor applied to the filter output.",
    FloatRestriction(RestrictionMode::Flex));
const FilterParameter<float> offset(
    "offset", defaults.offset,
    "Offset added to the filter output.",
    FloatRestriction(RestrictionMode::Flex));
const FilterParameter<std::string> border(
    "border", defaults.borderStrategy,
    "Border strategy (clamp, wrap, mirror, constant).",
    StringRestriction(RestrictionMode::Strict, {"clamp", "wrap", "mirror", "constant"}));
const FilterParameter<bool> splitKernelEnabled(
    "splitKernelEnabled", defaults.splitKernelEnabled,
    "Enables or disables the use of split kernels for convolution.",
    BoolRestriction());

// Bound the quadratic allocation before constructing a user-supplied blur.
constexpr int kMaxBlurSize = 255;
const FilterParameter<int> blurSize(
    "size", 3, "Blur kernel size. Must be odd (kernel needs a defined center).",
    IntRestriction(RestrictionMode::Strict, 1, kMaxBlurSize, 2, true));

const FilterParameter<float> maxVal(
    "maxVal", 1.0f, "Output value if threshold condition is met.",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<float> minVal(
    "minVal", 0.0f, "Output value if threshold condition is not met.",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<float> thresholdValue(
    "threshold", 0.5f, "Threshold value in normalized [0,1] space.",
    FloatRestriction(RestrictionMode::Flex, 0.0f, 1.0f));

const FilterParameter<std::string> mode(
    "mode", "absolute", "Defines which mode will be used ('absolute' or 'magnitude').",
    StringRestriction(RestrictionMode::Strict, {"absolute", "magnitude"}));

const FilterParameter<float> center(
    "center", kDefaultThresholdCenter, "Zero reference of the signal. Only applies in 'magnitude' mode.",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<float> sharpenAmount(
    "amount", 1.0f, "Controls the amount of sharpness.",
    FloatRestriction(RestrictionMode::Flex, 0.0f));

const FilterParameter<float> linearScale(
    "scale", 1.0f, "Multiplies each color channel by this value (contrast/brightness gain).",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<float> linearOffset(
    "offset", 0.0f, "Value added to each color channel after scaling (brightness shift).",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<RGB> alpha(
    "alpha", RGB{1, 1, 1}, "Three floats [0,1] for R, G, B alpha. 1 = filtered image, 0 = base image.",
    ArrayRestriction<float, 3>(FloatRestriction(RestrictionMode::Strict, 0, 1), {"R", "G", "B"}));

const FilterParameter<bool> greyscale(
    "greyscale", true, "Convert image to greyscale before applying the filter.",
    BoolRestriction());

const FilterParameter<bool> scharr(
    "scharr", false, "Use the Scharr operator instead of the Sobel operator.",
    BoolRestriction());

const FilterParameter<int> depth(
    "depth", 2, "Number of quantization levels.",
    IntRestriction(RestrictionMode::Strict, 2));

const FilterParameter<bool> perceptual(
    "perceptual", true, "Use perceptual quantization.",
    BoolRestriction());

const FilterParameter<float> diffusionAmount(
    "amount", 1.0f, "Amount of neighbor error diffusion, in [0,1].",
    FloatRestriction(RestrictionMode::Strict, 0.0f, 1.0f));

const FilterParameter<float> noise(
    "noise", 0.0f, "Amount of noise added to the error diffusion.",
    FloatRestriction(RestrictionMode::Flex, 0.0f));

const FilterParameter<bool> serpentine(
    "serpentine", true, "Use serpentine scanning for the dithering process.",
    BoolRestriction());

const FilterParameter<std::string> domain(
    "domain", "clamp", "'clamp' maps values to [0,1] before dithering; 'raw' applies on unbounded signal.",
    StringRestriction(RestrictionMode::Strict, {"clamp", "raw"}));

const FilterParameter<int> bayerLevels(
    "levels", kDefaultBayerLevels, "Size of the Bayer matrix (2^levels x 2^levels).",
    IntRestriction(RestrictionMode::Strict, kMinBayerLevels, kMaxBayerLevels));
} // namespace parameters
