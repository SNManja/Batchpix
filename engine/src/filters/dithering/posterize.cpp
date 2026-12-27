#include "filters/dithering.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"
#include <cmath>

void posterizeFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const float steps = ctx.read(parameters::depth) - 1;
    const bool perceptual = ctx.read(parameters::perceptual);
    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, [steps, perceptual](const auto& input, auto& output, int x, int y) {
        auto p = getPixelClamped(input, x, y);
        clampPixel(p);
        if (perceptual) perceptualGamma(p);
        p.r = std::round(p.r * steps) / steps;
        p.g = std::round(p.g * steps) / steps;
        p.b = std::round(p.b * steps) / steps;
        if (perceptual) linearizeGamma(p);
        setPixel(output, x, y, p);
    });
}
