#include "filters/blur.hpp"
#include "filters/operations/gaussian.hpp"
#include "registry/parameters.hpp"

void gaussianBlurFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int size = ctx.resolve(parameters::blurSize, src);
    const float sigma = ctx.resolve(parameters::gaussianSigma, src);
    convolutionConfig config(ctx, src);
    config.blurAlpha = ctx.read(parameters::blurAlpha);
    applyConvolution(src, dst, gaussianKernel(size, sigma), config);
}
