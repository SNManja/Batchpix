#include "filters/color.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void sepiaFilter(const image<float>& src, image<float>& dst, const filterContext& ctx){

    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, [ctx](const image<float>& src, image<float>& dst, int x, int y){

        setPixel(dst, x, y, getPixelConstant(src, x, y));
        pixel<float>* p = pixel_ptr(dst, x, y);
        if  (p) {
            float red = (p->r);
            float green = (p->g);
            float blue = (p->b);
            p->r = clamp((0.393*red)+(0.769*green)+(0.189*blue));
            p->g = clamp((0.349*red)+(0.686*green)+(0.168*blue));
            p->b = clamp((0.272*red)+(0.534*green)+(0.131*blue));
        }
    });
}
