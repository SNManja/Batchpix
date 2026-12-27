#include "registry/parameters.hpp"

namespace parameters {
const FilterParameter<std::string> flipDirection(
    "direction", "horizontal",
    "Horizontal swaps left and right. Vertical swaps top and bottom.",
    StringRestriction(RestrictionMode::Strict, {"horizontal", "vertical"}));
const FilterParameter<RGB> alpha(
    "alpha", RGB{1, 1, 1}, "Weight of the current result per RGB channel. Use 0 for the original, 1 for the result or 0.5 for an equal mix.",
    ArrayRestriction<float, 3>(FloatRestriction(RestrictionMode::Strict, 0, 1), {"R", "G", "B"}));

} // namespace parameters
