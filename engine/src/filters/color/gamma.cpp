#include "filters/color.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void gammaFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const float exponent = 1.f / ctx.read(parameters::gammaValue);
    applyPixelTransform(src, dst, [exponent](pixel<float> p) {
        applyGamma(p, exponent);
        return p;
    });
}
