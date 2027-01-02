#include "filters/artistic.hpp"
#include "filters/operations/color_math.hpp"
#include "filters/operations/point_transform.hpp"
#include "filters/operations/radial.hpp"
#include "registry/parameters.hpp"

namespace {
// Interpolate the premultiplied channel and its coverage together.
struct Sample { float value, alpha; };

Sample bilinear(const image<float>& src, float x, float y, float pixel<float>::*channel) {
    const int left = int(std::floor(x)), top = int(std::floor(y));
    auto sample = [&](int ix, int iy) {
        const int i = std::clamp(iy, 0, src.height - 1) * src.width + std::clamp(ix, 0, src.width - 1);
        const float a = src.alphaAt(i);
        return Sample{(src.data[i].*channel) * a, a};
    };
    auto mix = [](Sample a, Sample b, float t) {
        return Sample{(1 - t) * a.value + t * b.value, (1 - t) * a.alpha + t * b.alpha};
    };
    auto row = [&](int iy) { return mix(sample(left, iy), sample(left + 1, iy), x - left); };
    return mix(row(top), row(top + 1), y - top);
}
}

void chromaticAberrationFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const RadialFrame frame(src, ctx.read(parameters::effectCenter));
    const float shift = ctx.resolve(parameters::aberrationAmount, src);
    const float scale = shift / frame.halfDiagonal;
    resizeToMatchSrc(src, dst);
    const bool extend = ctx.read(parameters::extendAlpha) && src.hasAlpha();
    if (extend) dst.allocateAlpha();
    applyCoordinateTransform(src, dst, [=](const auto& input, auto& output, int x, int y) {
        const float dx = (x - frame.cx) * scale, dy = (y - frame.cy) * scale;
        const int i = y * input.width + x;
        const auto r = bilinear(input, x - dx, y - dy, &pixel<float>::r);
        const auto b = bilinear(input, x + dx, y + dy, &pixel<float>::b);
        const auto p = input.data[i];
        if (!extend) {
            output.data[i] = {r.alpha > 0 ? r.value / r.alpha : p.r, p.g,
                              b.alpha > 0 ? b.value / b.alpha : p.b};
            return;
        }
        const float a = input.alphaAt(i);
        const float coverage = std::max({r.alpha, a, b.alpha});
        output.setAlpha(i, coverage);
        output.data[i] = coverage > 0 ? pixel<float>{r.value / coverage, p.g * a / coverage, b.value / coverage} : p;
    });
}
