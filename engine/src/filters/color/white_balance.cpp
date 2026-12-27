#include "filters/color.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"
#include <cmath>

void whiteBalanceFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const float temperature = ctx.read(parameters::temperature);
    const float tint = ctx.read(parameters::tint);
    // Opposing gains in stops keep the geometric mean of the gains at one.
    const pixel<float> gain{std::exp2(temperature + tint / 2), std::exp2(-tint),
                            std::exp2(-temperature + tint / 2)};
    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, [gain](const auto& input, auto& output, int x, int y) {
        const auto p = getPixelClamped(input, x, y);
        setPixel(output, x, y, pixel<float>{p.r * gain.r, p.g * gain.g, p.b * gain.b});
    });
}
