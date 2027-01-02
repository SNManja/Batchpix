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
    applyPixelTransform(src, dst, [amount](pixel<float> p) {
        const float grey = weightedGrey(p);
        return pixel<float>{
            grey + amount * (p.r - grey),
            grey + amount * (p.g - grey),
            grey + amount * (p.b - grey)
        };
    });
}
