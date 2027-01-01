#include "filters/edges.hpp"
#include "filters/color.hpp"
#include "filters/operations/convolution.hpp"
#include "registry/parameters.hpp"
#include <cmath>
#include <utility>

void sobelOperatorFilter(const image<float>& src, image<float>& dst, const filterContext& cfg) {
    const bool greyscale = cfg.read(parameters::greyscale);
    const bool scharr = cfg.read(parameters::scharr);
    const convolutionConfig convConfig(cfg, src);
    image<float> grey;
    if (greyscale) {
        blackAndWhiteFilter(src, grey, cfg);
        if (src.hasAlpha()) {
            grey.allocateAlpha();
            for (size_t i = 0; i < src.data.size(); ++i) grey.setAlpha(i, src.alphaAt(i));
        }
    }
    const bool edges = cfg.read(parameters::includeAlphaEdges) && src.hasAlpha();
    std::vector<float> ax, ay;
    const auto& input = greyscale ? grey : src;

    static const Kernel sobelX({{-1, 0, 1}, {-2, 0, 2}, {-1, 0, 1}});
    static const Kernel sobelY({{-1, -2, -1}, {0, 0, 0}, {1, 2, 1}});
    static const Kernel scharrX({{-3, 0, 3}, {-10, 0, 10}, {-3, 0, 3}});
    static const Kernel scharrY({{-3, -10, -3}, {0, 0, 0}, {3, 10, 3}});

    image<float> gx, gy;
    applyConvolution(input, gx, scharr ? scharrX : sobelX, convConfig, edges ? &ax : nullptr);
    applyConvolution(input, gy, scharr ? scharrY : sobelY, convConfig, edges ? &ay : nullptr);

    // Each magnitude only needs the two gradients at this coordinate.
    for (std::size_t i = 0; i < gx.data.size(); ++i) {
        auto& x = gx.data[i];
        const auto& y = gy.data[i];
        x.r = std::sqrt(x.r * x.r + y.r * y.r);
        x.g = std::sqrt(x.g * x.g + y.g * y.g);
        x.b = std::sqrt(x.b * x.b + y.b * y.b);
        if (edges) {
            const float a = std::hypot(ax[i], ay[i]);
            x = {std::max(x.r, a), std::max(x.g, a), std::max(x.b, a)};
        }
    }
    dst = std::move(gx);
}
