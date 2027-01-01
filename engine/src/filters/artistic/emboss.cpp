#include "filters/artistic.hpp"
#include "filters/operations/convolution.hpp"
#include "registry/parameters.hpp"

void embossFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const convolutionConfig config(ctx, src);
    static const Kernel k({
        {-2, -1, 0},
        {-1, 1, 1},
        {0, 1, 2}
    });
    applyConvolution(src, dst, k, config);
}
