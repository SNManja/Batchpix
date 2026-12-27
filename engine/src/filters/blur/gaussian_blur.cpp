#include "filters/blur.hpp"
#include "filters/operations/gaussian.hpp"
#include "registry/parameters.hpp"

void gaussianBlurFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int size = ctx.read(parameters::blurSize);
    const double sigma = ctx.read(parameters::gaussianSigma);
    applyConvolution(src, dst, gaussianKernel(size, sigma), convolutionConfig(ctx));
}
