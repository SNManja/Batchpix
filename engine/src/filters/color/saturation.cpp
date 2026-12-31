#include "filters/operations/color_math.hpp"
#include "filters/color.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void saturationFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const float amount = ctx.read(parameters::saturationAmount);
    if (amount == 1.f) {
        dst = src.rgbCopy();
        return;
    }
    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, [amount](const auto& input, auto& output, int x, int y) {
        const auto p = getPixelClamped(input, x, y);
        const float grey = weightedGrey(p);
        setPixel(output, x, y, pixel<float>{
            grey + amount * (p.r - grey),
            grey + amount * (p.g - grey),
            grey + amount * (p.b - grey)
        });
    });
}
