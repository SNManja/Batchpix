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

const FilterParameter<std::string> mode(
    "mode", "absolute", "Use absolute for brightness above the cutoff. Use magnitude to select values farther than the cutoff from center, in either direction.",
    StringRestriction(RestrictionMode::Strict, {"absolute", "magnitude"}));

const FilterParameter<float> center(
    "center", kDefaultThresholdCenter, "Reference brightness for magnitude mode only. With center 0.5 and threshold 0.2, values below 0.3 or above 0.7 pass.",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<float> linearScale(
    "scale", 1.0f, "Multiply each RGB value before adding offset. Try 0.8 to dim the image or 1.2 to brighten it. Bright areas can clip.",
    FloatRestriction(RestrictionMode::Flex));

const FilterParameter<float> linearOffset(
    "offset", 0.0f, "Shift all channels after scaling. Try 0.05 to lift dark areas. Values outside 0 to 1 are clipped at this step.",
    FloatRestriction(RestrictionMode::Flex));

} // namespace parameters
