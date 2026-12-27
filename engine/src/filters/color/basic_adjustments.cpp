#include "filters/color.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void invertFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {

    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, [ctx](const image<float>& src, image<float>& dst, int x, int y){
        setPixel(dst, x, y, getPixelConstant(src, x, y));
        pixel<float>* p = pixel_ptr(dst, x, y);
        p->r = MAX_PIXEL_VALUE - p->r;
        p->g = MAX_PIXEL_VALUE - p->g;
        p->b = MAX_PIXEL_VALUE - p->b;

    });
}

void linearAdjustment(const image<float>& src, image<float>& dst, const filterContext& ctx){

    float offset = ctx.read(parameters::linearOffset); // Fix offset so it's relative to max value
    float scale = ctx.read(parameters::linearScale);

    //printf("offset value %f\nscale value %f\n",offset,scale);
    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, [offset, scale](const image<float>& src, image<float>& dst, int x, int y){

        setPixel(dst, x, y, getPixelConstant(src, x, y));
        pixel<float>* p = pixel_ptr(dst, x, y);
        if (p){
            p->r = clamp(p->r * scale + offset);
            p->g = clamp(p->g * scale + offset);
            p->b = clamp(p->b * scale + offset);
        }
    });
}
