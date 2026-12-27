#include "filters/color.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void gammaFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const float exponent = 1.f / ctx.read(parameters::gammaValue);
    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, [exponent](const auto& input, auto& output, int x, int y) {
        auto p = getPixelClamped(input, x, y);
        applyGamma(p, exponent);
        setPixel(output, x, y, p);
    });
}
