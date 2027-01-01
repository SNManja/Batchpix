#include "filters/dithering.hpp"
#include "filters/operations/dithering.hpp"
#include "registry/parameters.hpp"

namespace {
struct Posterize {
    bool perceptual, limited = true;
    int steps = 1;
    std::vector<float> levels;

    pixel<float> encode(pixel<float> p) const {
        if (limited) clampPixel(p);
        if (perceptual) perceptualGamma(p);
        return p;
    }

    pixel<float> limit(pixel<float> p) const {
        if (!levels.empty()) clampPixel(p);
        return p;
    }

    float channel(float v, float bias) const {
        if (levels.empty()) {
            const float scaled = v * steps;
            if (!bias) return std::round(scaled) / steps;
            const float base = std::floor(scaled);
            return (base + (scaled - base > .5f + bias)) / steps;
        }
        const auto right = std::upper_bound(levels.begin(), levels.end(), v);
        if (right == levels.begin()) return levels.front();
        if (right == levels.end()) return levels.back();
        const float left = *(right - 1);
        const float t = (v - left) / (*right - left);
        return (bias ? t > .5f + bias : t >= .5f) ? *right : left;
    }

    pixel<float> screen(pixel<float> p, double distance, float amount) const {
        const float limit = .5f - std::numeric_limits<float>::epsilon();
        const float bias = std::clamp(float(.5 - distance) * amount, -limit, limit);
        return quantize(p, bias).color;
    }

    dithering::Sample<pixel<float>> quantize(pixel<float> p, float bias) const {
        pixel<float> value{channel(p.r, bias), channel(p.g, bias), channel(p.b, bias)};
        auto color = value;
        if (perceptual) linearizeGamma(color);
        if (limited) clampPixel(color);
        return {color, value};
    }
};
}

BasicFilter preparePosterize(const filterContext& ctx) {
    const auto choice = ctx.read(parameters::quantization);
    Posterize q{};
    q.perceptual = ctx.read(parameters::perceptual);
    if (choice.type == "uniform") {
        q.steps = choice.params.read(parameters::depth) - 1;
        q.limited = choice.params.read(parameters::domain) == "clamp";
    } else {
        q.levels = choice.params.read(parameters::customLevels);
    }
    return dithering::compose(std::move(q), dithering::prepare(ctx.read(parameters::dithering)));
}

void posterizeFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    preparePosterize(ctx)(src, dst, ctx);
}
