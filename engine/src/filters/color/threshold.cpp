#include "filters/operations/color_math.hpp"
#include "filters/color.hpp"
#include "filters/operations/dithering.hpp"
#include "registry/parameters.hpp"

namespace {
struct Threshold {
    float low, high, threshold, center;
    bool magnitude;
    float encode(pixel<float> p) const {
        const float luma = weightedGrey(p);
        return magnitude ? std::fabs(luma - center) : luma;
    }
    float limit(float value) const { return clamp(value); }
    pixel<float> screen(float value, double distance, float amount) const {
        // Preserve the print screen's tie rule and solid endpoints.
        const float light = clamp(value);
        const double cutoff = (1.f - light) + (threshold - .5f);
        const float tone = light > 0 && (light == 1 || .5 + amount * (distance - .5) >= cutoff) ? high : low;
        return {tone, tone, tone};
    }
    dithering::Sample<float> quantize(float value, float bias) const {
        const bool pass = value > threshold + bias;
        const float tone = pass ? high : low;
        return {{tone, tone, tone}, pass ? 1.f : 0.f};
    }
};
}

BasicFilter prepareThreshold(const filterContext& ctx) {
    const auto range = ctx.read(parameters::outputRange);
    const auto mode = ctx.read(parameters::mode);
    const bool magnitude = mode.type == "magnitude";
    Threshold q{range.read(parameters::minVal), range.read(parameters::maxVal),
                ctx.read(parameters::thresholdValue), magnitude ? mode.params.read(parameters::center) : 0.f,
                magnitude};
    return dithering::compose(q, dithering::prepare(ctx.read(parameters::dithering)));
}

void thresholdingFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    prepareThreshold(ctx)(src, dst, ctx);
}
