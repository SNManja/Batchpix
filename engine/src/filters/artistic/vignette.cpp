#include "filters/artistic.hpp"
#include "filters/operations/point_transform.hpp"
#include "filters/operations/radial.hpp"
#include "registry/parameters.hpp"

void vignetteFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const float amount = ctx.read(parameters::vignetteAmount);
    const float radius = ctx.read(parameters::vignetteRadius);
    const float softness = ctx.read(parameters::vignetteSoftness);
    const RadialFrame frame(src, ctx.read(parameters::effectCenter));
    resizeToMatchSrc(src, dst);
    applyCoordinateTransform(src, dst, [=](const auto& input, auto& output, int x, int y) {
        const float distance = std::hypot(x - frame.cx, y - frame.cy) / frame.halfDiagonal;
        const float t = softness > 0 ? clamp((distance - radius) / softness) : float(distance > radius);
        const float falloff = t * t * (3.f - 2.f * t);
        setPixel(output, x, y, getPixelClamped(input, x, y) * (1.f - amount * falloff));
    });
}
