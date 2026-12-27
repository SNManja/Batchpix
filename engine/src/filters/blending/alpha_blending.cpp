#include "filters/blending.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void alphaBlending(const image<float>& src, image<float>& dst, const filterContext& ctx){

    const image<float>& base = ctx.base;
    if (src.width != base.width || src.height != base.height) {
        throw std::invalid_argument("Alpha blending requires matching source and original dimensions");
    }
    const auto alpha = ctx.read(parameters::alpha);
    resizeToMatchSrc(src, dst);

    applyPointTransform(src, dst, [&alpha, &base](const image<float>& src, image<float>& dst, int x, int y){
        pixel<float> pBase = getPixelConstant(base, x, y);
        pixel<float> pSrc = getPixelConstant(src, x, y);
        pixel<float>* pointDst = pixel_ptr(dst, x, y);
        if (pointDst){
            pointDst->r = clamp(pSrc.r * (alpha[0]) + pBase.r * (1 - alpha[0]));
            pointDst->g = clamp(pSrc.g * (alpha[1]) + pBase.g * (1 - alpha[1]));
            pointDst->b = clamp(pSrc.b * (alpha[2]) + pBase.b * (1 - alpha[2]));
        }
    });
}
