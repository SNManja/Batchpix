#include "registry/parameters.hpp"

namespace parameters {
const FilterParameter<Palette> mappingPalette(
    "palette", Palette{{0,0,0}, {1,1,1}}, "List of linear RGB colors. Each pixel uses the closest color.",
    VectorRestriction<RGB>(ArrayRestriction<float,3>(FloatRestriction(RestrictionMode::Strict,0,1), {"R","G","B"}), 1),
    {UIHint::Palette});
const FilterParameter<float> mappingContrast(
    "contrast", 1.f, "Contrast before palette mapping. Reduce to reveal detail in shadows.",
    FloatRestriction(RestrictionMode::Strict, 0, 3));
const FilterParameter<Gradient> gradientStops(
    "gradient", Gradient{{0, {0.008f, 0.012f, 0.055f}}, {.33f, {0.12f, 0.045f, 0.24f}},
                         {.67f, {0.88f, 0.26f, 0.12f}}, {1, {1.f, 0.92f, 0.58f}}},
    "Two or more colors with increasing positions from 0 to 1. Outside the stops, keep the end colors.",
    VectorRestriction<GradientStop>(GradientStopRestriction{}, 2), {UIHint::GradientEditor});
const FilterParameter<int> crtPitch(
    "pitch", 4, "Height of a scanline in output pixels. Match it to the size of a pixel block.",
    IntRestriction(RestrictionMode::Strict, 2, 32));
const FilterParameter<float> crtLines(
    "scanlines", .42f, "Darkening between scanlines. Zero disables the line pattern.",
    FloatRestriction(RestrictionMode::Strict, 0, 1));
const FilterParameter<float> crtMask(
    "mask", .18f, "Strength of the repeating red, green and blue phosphor stripes.",
    FloatRestriction(RestrictionMode::Strict, 0, 1));
}
