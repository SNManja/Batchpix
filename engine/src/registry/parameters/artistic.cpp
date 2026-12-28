#include "registry/parameters.hpp"

namespace parameters {
const FilterParameter<float> vignetteAmount(
    "amount", 0.75f, "Positive values darken the frame edges. Negative values brighten them.",
    FloatRestriction(RestrictionMode::Strict, -1, 1));

const FilterParameter<float> vignetteRadius(
    "radius", 0.25f, "Distance at which shading begins, relative to the center-to-corner distance.",
    FloatRestriction(RestrictionMode::Strict, 0, 2));

const FilterParameter<float> vignetteSoftness(
    "softness", 0.45f, "Width of the smooth transition beyond the radius. Zero gives a hard edge.",
    FloatRestriction(RestrictionMode::Strict, 0, 2));

const FilterParameter<Point> effectCenter(
    "center", Point{0.5f, 0.5f}, "Relative center from the top left. Both coordinates range from 0 to 1.",
    ArrayRestriction<float, 2>(FloatRestriction(RestrictionMode::Strict, 0, 1), {"X", "Y"}),
    {UIHint::Point2D});

const FilterParameter<float> grainAmount(
    "amount", 0.05f, "Maximum noise amplitude in perceptual space. Try 0.03 for fine grain.",
    FloatRestriction(RestrictionMode::Strict, 0, 1));

const FilterParameter<int> grainSeed(
    "seed", 1, "A positive seed repeats the same grain. Set 0 for new grain each run.",
    IntRestriction(RestrictionMode::Strict, 0),
    {UIHint::Seed});

const FilterParameter<bool> monochrome(
    "monochrome", true, "Use the same noise sample for all channels. Turn off for colored grain.", BoolRestriction());

const FilterParameter<RGB> shadows(
    "shadows", RGB{0.02f, 0.05f, 0.2f}, "Linear RGB color assigned to black.",
    ArrayRestriction<float, 3>(FloatRestriction(RestrictionMode::Strict, 0, 1), {"R", "G", "B"}),
    {UIHint::Color, {}, "highlights"});

const FilterParameter<RGB> highlights(
    "highlights", RGB{1.f, 0.65f, 0.1f}, "Linear RGB color assigned to white.",
    ArrayRestriction<float, 3>(FloatRestriction(RestrictionMode::Strict, 0, 1), {"R", "G", "B"}),
    {UIHint::Color});

const FilterParameter<float> duotoneAmount(
    "amount", 1, "Blend the two-color map with the input. Use 1 for the full effect.",
    FloatRestriction(RestrictionMode::Strict, 0, 1));

const FilterParameter<float> aberrationAmount(
    "amount", 4, "Radial red and blue shift in pixels at the corners for a centered image. Negative values swap directions.",
    FloatRestriction(RestrictionMode::Strict, -100, 100));

const FilterParameter<int> bloomSize(
    "size", 41, "Odd width of the glow window in pixels. Try a width close to six times sigma plus one.",
    IntRestriction(RestrictionMode::Strict, 1, 255, 2, true));

const FilterParameter<float> bloomSigma(
    "sigma", 7.f, "Standard deviation in pixels. Larger values spread the glow.",
    FloatRestriction(RestrictionMode::Strict, 0.1, 100));

const FilterParameter<float> bloomAmount(
    "amount", 2.f, "Strength of the blurred highlight layer. Values above 1 can clip on export.",
    FloatRestriction(RestrictionMode::Strict, 0, 5));

const FilterParameter<float> bloomThreshold(
    "threshold", 0.25f, "Only brightness above this value contributes to the glow.",
    FloatRestriction(RestrictionMode::Strict, 0, 1));

const FilterParameter<int> dotSize(
    "size", 8, "Spacing between dot centers in pixels. Try 8 to 16 for a visible print pattern.",
    IntRestriction(RestrictionMode::Strict, 2, 256));

const FilterParameter<float> dotAngle(
    "angle", 45, "Clockwise rotation of the dot grid in degrees.",
    FloatRestriction(RestrictionMode::Strict, 0, 180));

} // namespace parameters
