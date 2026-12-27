#include "filters/operations/color_math.hpp"
#include "filters/color.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void sepiaFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const float amount = ctx.read(parameters::sepiaAmount);
    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, [amount](const auto& input, auto& output, int x, int y) {
        const auto p = getPixelClamped(input, x, y);
        const pixel<float> sepia{
            clamp(0.393 * p.r + 0.769 * p.g + 0.189 * p.b),
            clamp(0.349 * p.r + 0.686 * p.g + 0.168 * p.b),
            clamp(0.272 * p.r + 0.534 * p.g + 0.131 * p.b)
        };
        setPixel(output, x, y, mixPixels(p, sepia, amount));
    });
}
