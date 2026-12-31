#include "filters/blur.hpp"
#include "filters/operations/convolution.hpp"
#include "registry/parameters.hpp"

void boxblurFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int blurSize = ctx.read(parameters::blurSize);
    const float weight = 1.0f / (blurSize * blurSize);
    const Kernel k(Kernel::Matrix(blurSize, std::vector<float>(blurSize, weight)));
    convolutionConfig config(ctx);
    config.blurAlpha = ctx.read(parameters::blurAlpha);
    applyConvolution(src, dst, k, config);
}
