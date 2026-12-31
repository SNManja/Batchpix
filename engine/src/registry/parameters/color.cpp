#include "registry/parameters.hpp"
#include "filters/color.hpp"

namespace parameters {
const FilterParameter<float> maxVal(
    "maxVal", 1.0f, "Output on all three channels when the test passes. Set this below minVal to reverse the tones.",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<float> minVal(
    "minVal", 0.0f, "Output on all three channels when the test fails, including an exact match with the cutoff.",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<float> thresholdValue(
    "threshold", 0.5f, "Cutoff in working intensity units. Lower it to send more pixels to maxVal. Try 0.25 for a brighter mask.",
    FloatRestriction(RestrictionMode::Flex, 0.0f, 1.0f));

const FilterParameter<float> center(
    "center", kDefaultThresholdCenter, "Reference brightness for magnitude mode only. With center 0.5 and threshold 0.2, values below 0.3 or above 0.7 pass.",
    FloatRestriction(RestrictionMode::Flex));

const SelectorParameter mode("mode", "Mode", "absolute", {
    {"absolute", "Absolute", {}, "Test brightness against the cutoff."},
    {"magnitude", "Magnitude", {center.clone()}, "Test the distance from the reference brightness."}
}, UIHint::Segmented);

const GroupParameter outputRange("outputRange", "Output range",
    {minVal.clone(), maxVal.clone()}, UIHint::Collapsible);

const FilterParameter<float> linearScale(
    "scale", 1.0f, "Multiply each RGB value before adding offset. Try 0.8 to dim the image or 1.2 to brighten it. Bright areas can clip.",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<float> linearOffset(
    "offset", 0.0f, "Shift all channels after scaling. Try 0.05 to lift dark areas. Values outside 0 to 1 are clipped at this step.",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<float> saturationAmount(
    "amount", 1.0f, "Set 0 for grayscale, 1 for the original colors or 1.25 for richer colors. Strong boosts can clip channels.",
    FloatRestriction(RestrictionMode::Strict, 0, 3));

const FilterParameter<float> gammaValue(
    "gamma", 1.0f, "Raise gamma above 1 to brighten midtones or lower it to darken them. Try 1.2. Signed responses retain their sign.",
    FloatRestriction(RestrictionMode::Strict, 0.1, 5));

const FilterParameter<float> temperature(
    "temperature", 0.0f, "Move toward blue with negative values or amber with positive values. Try 0.2 to warm a cool image.",
    FloatRestriction(RestrictionMode::Strict, -1, 1),
    {UIHint::GradientSlider, {"#4285ff", "#ffffff", "#ff9933"}});

const FilterParameter<float> tint(
    "tint", 0.0f, "Move toward green with negative values or magenta with positive values. Start with small changes such as 0.1.",
    FloatRestriction(RestrictionMode::Strict, -1, 1),
    {UIHint::GradientSlider, {"#41c979", "#ffffff", "#e15dc7"}});

const FilterParameter<float> sepiaAmount(
    "amount", 1, "Mix the current input with its sepia version. Use 0 for the input and 1 for full sepia.",
    FloatRestriction(RestrictionMode::Strict, 0, 1));

} // namespace parameters
