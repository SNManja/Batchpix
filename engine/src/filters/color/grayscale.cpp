#include "filters/operations/color_math.hpp"
#include "filters/color.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void blackAndWhiteFilter(const image<float>& src, image<float>& dst, const filterContext& ctx){

    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, [ctx](const image<float>& src, image<float>& dst, int x, int y){
        setPixel(dst, x, y, getPixelConstant(src, x, y));
        pixel<float>* p = pixel_ptr(dst, x, y);
        if (p){
            const float formula = weightedGrey(*p);
            p->r = formula;
            p->g = formula;
            p->b = formula;
        }
    });
}
