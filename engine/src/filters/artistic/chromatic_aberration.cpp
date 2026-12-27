#include "filters/artistic.hpp"
#include "filters/operations/color_math.hpp"
#include "filters/operations/point_transform.hpp"
#include "filters/operations/radial.hpp"
#include "registry/parameters.hpp"

namespace {
pixel<float> bilinear(const image<float>& src, float x, float y) {
    const int left = int(std::floor(x)), top = int(std::floor(y));
    auto row = [&](int iy) {
        return mixPixels(getPixelClamped(src, left, iy), getPixelClamped(src, left + 1, iy), x - left);
    };
    return mixPixels(row(top), row(top + 1), y - top);
}
}

void chromaticAberrationFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const RadialFrame frame(src, ctx.read(parameters::effectCenter));
    const float scale = ctx.read(parameters::aberrationAmount) / frame.halfDiagonal;
    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, [=](const auto& input, auto& output, int x, int y) {
        const float dx = (x - frame.cx) * scale, dy = (y - frame.cy) * scale;
        setPixel(output, x, y, pixel<float>{bilinear(input, x - dx, y - dy).r,
                                             getPixelClamped(input, x, y).g,
                                             bilinear(input, x + dx, y + dy).b});
    });
}
