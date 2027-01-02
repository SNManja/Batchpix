#include "filters/color.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"
#include <algorithm>

void invertFilter(const image<float>& src, image<float>& dst, const filterContext&) {
    applyPixelTransform(src, dst, [](pixel<float> p) {
        return pixel<float>{MAX_PIXEL_VALUE - p.r, MAX_PIXEL_VALUE - p.g, MAX_PIXEL_VALUE - p.b};
    });
}

void linearAdjustment(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const float offset = ctx.read(parameters::linearOffset);
    const float scale = ctx.read(parameters::linearScale);
    const auto adjust = [offset, scale](float value) {
        return std::clamp(value * scale + offset, MIN_PIXEL_VALUE, MAX_PIXEL_VALUE);
    };
    applyPixelTransform(src, dst, [adjust](pixel<float> p) {
        return pixel<float>{adjust(p.r), adjust(p.g), adjust(p.b)};
    });
}
