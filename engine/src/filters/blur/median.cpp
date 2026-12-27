#include "filters/blur.hpp"
#include "execution/parallel_for_rows.hpp"
#include "filters/operations/convolution.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"
#include <algorithm>

void medianFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int size = ctx.read(parameters::medianSize);
    const auto sample = getPixelFunction(ctx.read(parameters::border));
    const int radius = size / 2;
    resizeToMatchSrc(src, dst);
    parallelForRows(src.height, 0, [&](int first, int last) {
        // Allocate once per worker, not once per pixel.
        std::vector<float> r(size * size), g(size * size), b(size * size);
        auto middle = [](auto& values) {
            auto mid = values.begin() + values.size() / 2;
            std::nth_element(values.begin(), mid, values.end());
            return *mid;
        };
        for (int y = first; y < last; ++y) {
            for (int x = 0; x < src.width; ++x) {
                int i = 0;
                for (int dy = -radius; dy <= radius; ++dy) {
                    for (int dx = -radius; dx <= radius; ++dx) {
                        const auto p = sample(src, x + dx, y + dy);
                        r[i] = p.r;
                        g[i] = p.g;
                        b[i++] = p.b;
                    }
                }
                setPixel(dst, x, y, pixel<float>{middle(r), middle(g), middle(b)});
            }
        }
    });
}
