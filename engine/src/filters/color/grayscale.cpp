#include "filters/color.hpp"
#include "filters/operations/color_math.hpp"
#include "filters/operations/point_transform.hpp"

void blackAndWhiteFilter(const image<float>& src, image<float>& dst, const filterContext&) {
    applyPixelTransform(src, dst, [](pixel<float> p) {
        const float grey = weightedGrey(p);
        return pixel<float>{grey, grey, grey};
    });
}
