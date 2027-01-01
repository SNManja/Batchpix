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

const FilterParameter<float> bayerAmount(
    "amount", 1.f, "Strength of the ordered pattern. Use zero for plain quantization.",
    FloatRestriction(RestrictionMode::Strict, 0, 1));
const FilterParameter<int> ditherSize(
    "size", 1, "Width of a Bayer cell in pixels. Match Pixelate size to align the pattern with blocks.",
    IntRestriction(RestrictionMode::Strict, 1, 4096));
const GroupParameter noiseSettings("noiseSettings", "Noise settings", {noise.clone(), noiseSeed.clone()},
                                   UIHint::Collapsible);

static ParameterGroup diffusionFields() {
    return {diffusionAmount.clone(), serpentine.clone(), noiseSettings.clone()};
}

const FilterParameter<int> dotSize(
    "size", 8, "Spacing between dot centers in pixels. Try 8 to 16 for a visible print pattern.",
    IntRestriction(RestrictionMode::Strict, 2, 256));

const FilterParameter<float> dotAngle(
    "angle", 45, "Clockwise rotation of the dot grid in degrees.",
    FloatRestriction(RestrictionMode::Strict, 0, 180));

const FilterParameter<std::string> dotShape(
    "shape", "circle", "Shape of the ink pattern within each rotated cell.",
    StringRestriction(RestrictionMode::Strict, {"circle", "square", "diamond", "line"}));

const SelectorParameter dithering("dithering", "Dithering", "none", {
    {"none", "None", {}, "Quantize each pixel independently."},
    {"bayer", "Bayer", {bayerAmount.clone(), bayerLevels.clone(), ditherSize.clone()},
        "Use a repeating pattern of thresholds."},
    {"halftone", "Halftone", {dotSize.clone(), dotAngle.clone(), bayerAmount.clone(), dotShape.clone()},
        "Sample the center of each cell and vary ink coverage with tone."},
    {"floydSteinberg", "Floyd-Steinberg", diffusionFields(), "Diffuse error to four neighbors."},
    {"atkinson", "Atkinson", diffusionFields(), "Send one eighth of the error to each of six neighbors."}
});

const FilterParameter<std::vector<float>> customLevels(
    "levels", {0.f, .25f, .75f, 1.f}, "Increasing output values per channel in the selected working space.",
    VectorRestriction<float>(FloatRestriction(RestrictionMode::Strict, 0, 1), 2, std::nullopt, true));

const SelectorParameter quantization("quantization", "Quantization", "uniform", {
    {"uniform", "Uniform", {depth.clone(), domain.clone()}, "Equally spaced levels in each channel."},
    {"custom", "Custom", {customLevels.clone()}, "Choose the positions of the levels."}
}, UIHint::Segmented);

const SelectorParameter interpolation("interpolation", "Interpolation", "linear", {
    {"linear", "Linear", {}, "Blend adjacent colors in linear RGB."},
    {"nearest", "Nearest", {dithering.clone()}, "Choose a single gradient stop."}
}, UIHint::Segmented);
} // namespace parameters
