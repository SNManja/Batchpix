#include "filters/edges.hpp"
#include "filters/operations/convolution.hpp"
#include "registry/parameters.hpp"

void laplacianOfGaussianFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const convolutionConfig config(ctx);
    static const Kernel k({
        {0, 0, -1, 0, 0},
        {0, -1, -2, -1, 0},
        {-1, -2, 12, -2, -1},
        {0, -1, -2, -1, 0},
        {0, 0, -1, 0, 0}
    });
    applyConvolution(src, dst, k, config);
}
