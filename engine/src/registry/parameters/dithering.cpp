#include "registry/parameters.hpp"
#include "filters/dithering.hpp"

namespace parameters {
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
    FloatRestriction(RestrictionMode::Flex, 0.0f, 1.0f));

const FilterParameter<int> noiseSeed(
    "seed", 0, "Use 0 for fresh noise on each run. Set a positive integer to repeat the same pattern. Requires noise and amount above 0.",
    IntRestriction(RestrictionMode::Strict, 0),
    {UIHint::Seed});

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
