#include "filters/artistic.hpp"
#include "filters/operations/color_math.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"
#include <cmath>

void halftoneFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int size = ctx.read(parameters::dotSize);
    const double angle = ctx.read(parameters::dotAngle) * std::acos(-1.0) / 180;
    const double c = std::cos(angle), s = std::sin(angle);
    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, [=](const auto& input, auto& output, int x, int y) {
        // Find the nearest dot on a rotated lattice, then sample its center.
        const double u = std::round((x * c + y * s) / size) * size;
        const double v = std::round((y * c - x * s) / size) * size;
        const double cx = u * c - v * s, cy = u * s + v * c;
        const auto sample = getPixelClamped(input, std::lround(cx), std::lround(cy));
        const float light = clamp(weightedGrey(sample));
        const double dx = x - cx, dy = y - cy;
        const float value = light == 0 || dx * dx + dy * dy < (1 - light) * size * size * 0.5 ? 0.f : 1.f;
        setPixel(output, x, y, pixel<float>{value, value, value});
    });
}
