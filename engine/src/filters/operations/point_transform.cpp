#include "filters/operations/point_transform.hpp"
#include "execution/parallel_for_rows.hpp"
#include <stdexcept>

void applyPointTransform(const image<float>& src, image<float>& dst, coordinateFunction f){
    if (src.height != dst.height || src.width != dst.width) {
        throw std::invalid_argument("Source and destination images must have the same dimensions");
    }
    parallelForRows(dst.height, 0, [=, &src, &dst, &f](int y0, int y1) {
        for (int y = y0; y < y1; y++) {
            for (int x = 0; x < src.width; x++) {
                f(src, dst, x, y);
            }
        }
    });
}
