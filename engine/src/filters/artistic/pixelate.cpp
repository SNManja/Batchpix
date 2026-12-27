#include "filters/artistic.hpp"
#include "filters/operations/point_transform.hpp"
#include "execution/parallel_for_rows.hpp"
#include "registry/parameters.hpp"
#include <algorithm>

void pixelateFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int size = ctx.read(parameters::pixelateSize);
    resizeToMatchSrc(src, dst);
    // Partition block rows so workers never write to the same block.
    const int rows = src.height / size + (src.height % size != 0);
    parallelForRows(rows, 0, [&](int first, int last) {
        for (int row = first; row < last; ++row) {
            const int top = row * size;
            const int bottom = top + std::min(size, src.height - top);
            for (int left = 0; left < src.width;) {
                const int right = left + std::min(size, src.width - left);
                double r = 0, g = 0, b = 0;
                for (int y = top; y < bottom; ++y) {
                    for (int x = left; x < right; ++x) {
                        const auto& p = src.data[y * src.width + x];
                        r += p.r;
                        g += p.g;
                        b += p.b;
                    }
                }
                const int count = (bottom - top) * (right - left);
                const pixel<float> mean(r / count, g / count, b / count);
                for (int y = top; y < bottom; ++y)
                    std::fill_n(dst.data.begin() + y * dst.width + left, right - left, mean);
                left = right;
            }
        }
    });
}
