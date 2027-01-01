#include "registry/parameters.hpp"
#include "filters/operations/convolution.hpp"

namespace parameters {
const FilterParameter<bool> blurAlpha(
    "blurAlpha", false, "Blur the silhouette as well as the color. Leave off to keep the original opacity.",
    BoolRestriction());
const FilterParameter<bool> filterAlpha(
    "filterAlpha", false, "Apply the median to opacity too. This can remove small holes or thin features.",
    BoolRestriction());
const FilterParameter<bool> pixelateAlpha(
    "pixelateAlpha", false, "Give the silhouette block edges by averaging opacity within each block.",
    BoolRestriction());
const FilterParameter<bool> extendAlpha(
    "extendAlpha", false, "Allow this effect to spread into transparent areas beyond the original silhouette.",
    BoolRestriction());
const FilterParameter<bool> includeAlphaEdges(
    "includeAlphaEdges", false, "Include edges formed by changes in opacity. The output retains its silhouette.",
    BoolRestriction());

const convolutionConfig defaults{};
const FilterParameter<LengthValue> stride(
    "stride", {double(defaults.stride)},
    "Distance in pixels between samples on both axes. Use 1 to keep dimensions. With 2, a 1001-pixel edge becomes 501 pixels.",
    LengthRestriction(kMinStride, std::numeric_limits<int>::max(), LengthRestriction::Resolution::Stride));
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
const FilterParameter<LengthValue> blurSize(
    "size", {3}, "Width and height of the square neighborhood in pixels. Try 3 for light smoothing or 9 for stronger blur. Use an odd size.",
    LengthRestriction(1, kMaxBlurSize, LengthRestriction::Resolution::Odd));

const FilterParameter<float> sharpenAmount(
    "amount", 1.0f, "Strength of the detail boost. Start at 0.25 for subtle sharpening. Large values can exaggerate noise and create halos.",
    FloatRestriction(RestrictionMode::Flex, 0.0f));

const FilterParameter<bool> greyscale(
    "greyscale", true, "Detect brightness edges in grayscale. Turn off to detect changes in each RGB channel separately and keep colored edges.",
    BoolRestriction());

const FilterParameter<bool> scharr(
    "scharr", false, "Switch to stronger Scharr weights. Try reducing scale to one quarter of your Sobel setting for a similar response on straight edges.",
    BoolRestriction());

const FilterParameter<LengthValue> gaussianSigma(
    "sigma", {1.0f}, "Standard deviation in pixels. Larger values spread the blur. Try size 13 with sigma 2 to cover three standard deviations per side.",
    LengthRestriction(0.1, 100, LengthRestriction::Resolution::Continuous));

const FilterParameter<LengthValue> motionSize(
    "size", {5}, "Odd length along the dominant axis. Use 1 to leave the image sharp.",
    LengthRestriction(1, 255, LengthRestriction::Resolution::Odd));

const FilterParameter<float> motionAngle(
    "angle", 45, "Clockwise degrees from horizontal. Try 90 for vertical motion.",
    FloatRestriction(RestrictionMode::Strict, 0, 180));

const FilterParameter<LengthValue> medianSize(
    "size", {3}, "Odd neighborhood width. Start at 3 for isolated specks. Large windows cost more and remove fine detail.",
    LengthRestriction(1, 15, LengthRestriction::Resolution::Odd));

const FilterParameter<LengthValue> detailSize(
    "size", {7}, "Odd width of the Gaussian window in pixels. Try a width close to six times sigma plus one.",
    LengthRestriction(1, 255, LengthRestriction::Resolution::Odd));

const FilterParameter<float> detailAmount(
    "amount", 1, "Multiply detail before adding it back. Start at 0.5 for subtle sharpening.",
    FloatRestriction(RestrictionMode::Strict, 0, 5));

const FilterParameter<float> detailThreshold(
    "threshold", 0, "Minimum absolute channel difference to sharpen. Raise it to leave small fluctuations untouched.",
    FloatRestriction(RestrictionMode::Strict, 0, 1));

} // namespace parameters
