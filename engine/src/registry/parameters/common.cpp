#include "registry/parameters.hpp"

namespace parameters {
const FilterParameter<std::string> flipDirection(
    "direction", "horizontal",
    "Horizontal swaps left and right. Vertical swaps top and bottom.",
    StringRestriction(RestrictionMode::Strict, {"horizontal", "vertical"}));
const FilterParameter<int> pixelateSize(
    "size", 8, "Side of each square block in pixels. Size 1 preserves the image. Partial blocks at the edges use only available pixels.",
    IntRestriction(RestrictionMode::Strict, 1, 4096));

} // namespace parameters
