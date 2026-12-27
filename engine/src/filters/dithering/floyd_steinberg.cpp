#include "filters/dithering.hpp"
#include "filters/operations/error_diffusion.hpp"

void floydSteinbergFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    diffuseError(src, dst, ctx, {
        {1, 0, 7.f / 16}, {-1, 1, 3.f / 16}, {0, 1, 5.f / 16}, {1, 1, 1.f / 16}
    });
}
