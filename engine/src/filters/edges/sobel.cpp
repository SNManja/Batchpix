#include "filters/edges.hpp"
#include "filters/color.hpp"
#include "filters/operations/convolution.hpp"
#include "registry/parameters.hpp"
#include <cmath>
#include <utility>

void sobelOperatorFilter(const image<float>& src, image<float>& dst, const filterContext& cfg) {
    const bool greyscale = cfg.read(parameters::greyscale);
    const bool scharr = cfg.read(parameters::scharr);
    const convolutionConfig convConfig(cfg);
    image<float> grey;
    if (greyscale) blackAndWhiteFilter(src, grey, cfg);
    const auto& input = greyscale ? grey : src;

    static const Kernel sobelX({{-1, 0, 1}, {-2, 0, 2}, {-1, 0, 1}});
    static const Kernel sobelY({{-1, -2, -1}, {0, 0, 0}, {1, 2, 1}});
    static const Kernel scharrX({{-3, 0, 3}, {-10, 0, 10}, {-3, 0, 3}});
    static const Kernel scharrY({{-3, -10, -3}, {0, 0, 0}, {3, 10, 3}});

    image<float> gx, gy;
    applyConvolution(input, gx, scharr ? scharrX : sobelX, convConfig);
    applyConvolution(input, gy, scharr ? scharrY : sobelY, convConfig);

    // Each magnitude only needs the two gradients at this coordinate.
    for (std::size_t i = 0; i < gx.data.size(); ++i) {
        auto& x = gx.data[i];
        const auto& y = gy.data[i];
        x.r = std::sqrt(x.r * x.r + y.r * y.r);
        x.g = std::sqrt(x.g * x.g + y.g * y.g);
        x.b = std::sqrt(x.b * x.b + y.b * y.b);
    }
    dst = std::move(gx);
}
