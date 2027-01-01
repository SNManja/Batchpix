#include "filters/edges.hpp"
#include "filters/operations/convolution.hpp"
#include "registry/parameters.hpp"

void laplacianOfGaussianFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const convolutionConfig config(ctx, src);
    static const Kernel k({
        {0, 0, -1, 0, 0},
        {0, -1, -2, -1, 0},
        {-1, -2, 16, -2, -1},
        {0, -1, -2, -1, 0},
        {0, 0, -1, 0, 0}
    });
    const bool edges = ctx.read(parameters::includeAlphaEdges) && src.hasAlpha();
    std::vector<float> response;
    applyConvolution(src, dst, k, config, edges ? &response : nullptr);
    for (size_t i = 0; i < response.size(); ++i) {
        // Preserve the polarity of the stronger response, applying offset only once.
        const auto strongest = [&](float v) {
            return std::abs(response[i]) > std::abs(v - config.offset) ? response[i] + config.offset : v;
        };
        auto& p = dst.data[i];
        p = {strongest(p.r), strongest(p.g), strongest(p.b)};
    }
}
