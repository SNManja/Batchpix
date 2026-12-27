#include "filters/artistic.hpp"
#include "filters/operations/color_math.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void duotoneFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const auto low = ctx.read(parameters::shadows);
    const auto high = ctx.read(parameters::highlights);
    const pixel<float> shadows{low[0], low[1], low[2]};
    const pixel<float> highlights{high[0], high[1], high[2]};
    const float amount = ctx.read(parameters::duotoneAmount);
    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, [=](const auto& input, auto& output, int x, int y) {
        const auto p = getPixelClamped(input, x, y);
        const auto mapped = mixPixels(shadows, highlights, clamp(weightedGrey(p)));
        setPixel(output, x, y, mixPixels(p, mapped, amount));
    });
}
