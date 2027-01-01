#include "filters/blur.hpp"
#include "execution/parallel_for_rows.hpp"
#include "filters/operations/convolution.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"
#include <algorithm>

void medianFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int size = ctx.resolve(parameters::medianSize, src);
    const auto border = ctx.read(parameters::border);
    const auto sample = getPixelFunction(border);
    const bool filterAlpha = ctx.read(parameters::filterAlpha) && src.hasAlpha();
    const int radius = size / 2;
    if (size == 1) {
        dst = src.rgbCopy();
        return;
    }
    resizeToMatchSrc(src, dst);
    if (filterAlpha) dst.allocateAlpha();
    parallelForRows(src.height, 0, [&](int first, int last) {
        // Allocate once per worker, not once per pixel.
        std::vector<float> r(size * size), g(size * size), b(size * size);
        auto middle = [](auto& values) {
            auto mid = values.begin() + values.size() / 2;
            std::nth_element(values.begin(), mid, values.end());
            return *mid;
        };
        std::vector<float> alpha(src.hasAlpha() ? size * size : 0);
        std::vector<std::pair<float, float>> samples(alpha.size());
        auto weightedMedian = [&](auto& channel) {
            if (!src.hasAlpha()) return middle(channel);
            double total = 0;
            size_t n = 0;
            for (size_t i = 0; i < alpha.size(); ++i) {
                if (alpha[i] == 0) continue;
                total += alpha[i];
                samples[n++] = {channel[i], alpha[i]};
            }
            if (!n) return 0.f;
            std::sort(samples.begin(), samples.begin() + n);
            double cumulative = 0;
            for (size_t i = 0; i < n; ++i) {
                cumulative += samples[i].second;
                if (2 * cumulative >= total) return samples[i].first;
            }
            return samples[n - 1].first;
        };
        for (int y = first; y < last; ++y) {
            for (int x = 0; x < src.width; ++x) {
                int i = 0;
                for (int dy = -radius; dy <= radius; ++dy) {
                    for (int dx = -radius; dx <= radius; ++dx) {
                        const auto p = sample(src, x + dx, y + dy);
                        if (src.hasAlpha()) alpha[i] = sampleAlpha(src, x + dx, y + dy, border);
                        r[i] = p.r;
                        g[i] = p.g;
                        b[i++] = p.b;
                    }
                }
                setPixel(dst, x, y, pixel<float>{weightedMedian(r), weightedMedian(g), weightedMedian(b)});
                if (filterAlpha) dst.setAlpha(y * dst.width + x, middle(alpha));
            }
        }
    });
}
