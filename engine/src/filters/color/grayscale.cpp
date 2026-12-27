#include "filters/color.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void blackAndWhiteFilter(const image<float>& src, image<float>& dst, const filterContext& ctx){

    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, [ctx](const image<float>& src, image<float>& dst, int x, int y){
        setPixel(dst, x, y, getPixelConstant(src, x, y));
        pixel<float>* p = pixel_ptr(dst, x, y);
        if (p){
            float formula = 0.299 * (p->r) + 0.587 * (p->g) + 0.114* (p->b);
            p->r = formula;
            p->g = formula;
            p->b = formula;
        }
    });
}
