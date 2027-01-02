#include "filters/transform.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void mirrorFilter(const image<float>& src, image<float>& dst, const filterContext& ctx){

    resizeToMatchSrc(src, dst);
    if (src.hasAlpha()) dst.allocateAlpha();
    const bool vertical = ctx.read(parameters::flipDirection) == "vertical";
    applyCoordinateTransform(src, dst, [vertical](const image<float>& src, image<float>& dst, int x, int y){
        const int sx = vertical ? x : src.width - 1 - x;
        const int sy = vertical ? src.height - 1 - y : y;
        setPixel(dst, x, y, getPixelClamped(src, sx, sy));
        if (src.hasAlpha()) dst.setAlpha(y * dst.width + x, src.alphaAt(sy * src.width + sx));
    });
}
