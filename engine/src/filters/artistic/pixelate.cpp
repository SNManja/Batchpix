#include "filters/artistic.hpp"
#include "filters/operations/point_transform.hpp"
#include "execution/parallel_for_rows.hpp"
#include "registry/parameters.hpp"
#include <algorithm>

void pixelateFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int size = ctx.resolve(parameters::pixelateSize, src);
    if (size == 1) {
        dst = src.rgbCopy();
        return;
    }
    resizeToMatchSrc(src, dst);
    const bool pixelateAlpha = ctx.read(parameters::pixelateAlpha) && src.hasAlpha();
    if (pixelateAlpha) dst.allocateAlpha();
    // Partition block rows so workers never write to the same block.
    const int rows = src.height / size + (src.height % size != 0);
    parallelForRows(rows, 0, [&](int first, int last) {
        for (int row = first; row < last; ++row) {
            const int top = row * size;
            const int bottom = top + std::min(size, src.height - top);
            for (int left = 0; left < src.width;) {
                const int right = left + std::min(size, src.width - left);
                double r = 0, g = 0, b = 0, coverage = 0;
                for (int y = top; y < bottom; ++y) {
                    for (int x = left; x < right; ++x) {
                        const auto& p = src.data[y * src.width + x];
                        const double a = src.alphaAt(y * src.width + x);
                        coverage += a;
                        r += p.r * a;
                        g += p.g * a;
                        b += p.b * a;
                    }
                }
                const int count = (bottom - top) * (right - left);
                const auto mean = coverage > 0 ? pixel<float>{float(r / coverage), float(g / coverage),
                                                             float(b / coverage)} : pixel<float>{};
                for (int y = top; y < bottom; ++y) {
                    std::fill_n(dst.data.begin() + y * dst.width + left, right - left, mean);
                    if (pixelateAlpha)
                        for (int x = left; x < right; ++x)
                            dst.setAlpha(y * dst.width + x, coverage / count);
                }
                left = right;
            }
        }
    });
}
