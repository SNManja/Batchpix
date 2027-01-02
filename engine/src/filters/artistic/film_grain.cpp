#include "filters/artistic.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"
#include <cstdint>
#include <random>

namespace {
// Mix the sample index independently so row scheduling cannot affect the pattern.
float grain(std::uint32_t index, std::uint32_t seed) {
    std::uint32_t v = index + seed * 0x9e3779b9u;
    v ^= v >> 16;
    v *= 0x7feb352du;
    v ^= v >> 15;
    v *= 0x846ca68bu;
    v ^= v >> 16;
    return float(v >> 8) * 0x1p-23f - 1.f;
}
}

void filmGrainFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const float amount = ctx.read(parameters::grainAmount);
    const bool mono = ctx.read(parameters::monochrome);
    const int requested = ctx.read(parameters::grainSeed);
    if (amount == 0) {
        dst = src.rgbCopy();
        return;
    }
    const std::uint32_t seed = requested ? requested : std::random_device{}();
    resizeToMatchSrc(src, dst);
    applyCoordinateTransform(src, dst, [=](const auto& input, auto& output, int x, int y) {
        auto p = getPixelClamped(input, x, y);
        const auto index = 3u * (std::uint32_t(y) * input.width + x);
        const float red = grain(index, seed);
        perceptualGamma(p);
        p.r = clamp(p.r + amount * red);
        p.g = clamp(p.g + amount * (mono ? red : grain(index + 1, seed)));
        p.b = clamp(p.b + amount * (mono ? red : grain(index + 2, seed)));
        linearizeGamma(p);
        setPixel(output, x, y, p);
    });
}
