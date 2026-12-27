#include "filters/color.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void thresholdingFilter(const image<float>& src, image<float>& dst, const filterContext& ctx){
    float maxVal = ctx.read(parameters::maxVal);
    float minVal = ctx.read(parameters::minVal);
    float threshold = ctx.read(parameters::thresholdValue);
    std::string mode = ctx.read(parameters::mode); // Absolute, magnitude

    const bool isMagnitude = (mode == "magnitude");
    const float center = ctx.read(parameters::center);
    resizeToMatchSrc(src, dst);
    if (!isMagnitude){
        applyPointTransform(src, dst, [minVal, maxVal, threshold, ctx](const image<float>& src, image<float>& dst, int x, int y){
            setPixel(dst, x, y, getPixelConstant(src, x, y));
            pixel<float>* p = pixel_ptr(dst, x, y);
            if (!p) return;
            float luma = 0.299 * (p->r) + 0.587 * (p->g) + 0.114 * (p->b);
            if (luma > (MAX_PIXEL_VALUE*threshold)) {
                p->r = maxVal; p->g = maxVal; p->b = maxVal;
            } else {
                p->r = minVal; p->g = minVal; p->b = minVal;
            }
        });
    } else {
        applyPointTransform(src, dst, [minVal, maxVal, threshold, center, ctx](const image<float>& src, image<float>& dst, int x, int y){
            setPixel(dst, x, y, getPixelConstant(src, x, y));
            pixel<float>* p = pixel_ptr(dst, x, y);
            if (!p) return;
            float luma = 0.299 * (p->r) + 0.587 * (p->g) + 0.114 * (p->b);
            if (std::fabs(luma - center)> (MAX_PIXEL_VALUE*threshold)) {
                p->r = maxVal; p->g = maxVal; p->b = maxVal;
            } else {
                p->r = minVal; p->g = minVal; p->b = minVal;
            }
        });
    }
}
