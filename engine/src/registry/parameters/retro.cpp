#include "registry/parameters.hpp"

namespace parameters {
const FilterParameter<std::string> consolePalette(
    "palette", "Pocket Green", "Choose a handheld, home console or arcade palette.",
    StringRestriction(RestrictionMode::Strict, {"Pocket Green", "Pocket Silver", "Virtual Red",
                                               "Cartridge 8", "Arcade 16", "Pocket Color"}));
const FilterParameter<float> consoleDither(
    "dither", .6f, "Strength of the ordered pattern between colors. Use zero for flat bands.",
    FloatRestriction(RestrictionMode::Strict, 0, 1));
const FilterParameter<float> consoleContrast(
    "contrast", 1.1f, "Contrast before palette mapping. Reduce to reveal detail in shadows.",
    FloatRestriction(RestrictionMode::Strict, 0, 3));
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
