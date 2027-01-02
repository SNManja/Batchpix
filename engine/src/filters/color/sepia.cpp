#include "filters/operations/color_math.hpp"
#include "filters/color.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void sepiaFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const float amount = ctx.read(parameters::sepiaAmount);
    applyPixelTransform(src, dst, [amount](pixel<float> p) {
        const pixel<float> sepia{
            clamp(0.393 * p.r + 0.769 * p.g + 0.189 * p.b),
            clamp(0.349 * p.r + 0.686 * p.g + 0.168 * p.b),
            clamp(0.272 * p.r + 0.534 * p.g + 0.131 * p.b)
        };
        return mixPixels(p, sepia, amount);
    });
}
