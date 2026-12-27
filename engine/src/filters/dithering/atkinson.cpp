#include "filters/dithering.hpp"
#include "filters/operations/error_diffusion.hpp"

void atkinsonFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    // Atkinson deliberately discards the remaining quarter of the error.
    constexpr float w = 1.f / 8;
    diffuseError(src, dst, ctx, {
        {1, 0, w}, {2, 0, w}, {-1, 1, w}, {0, 1, w}, {1, 1, w}, {0, 2, w}
    });
}
