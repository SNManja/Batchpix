#include "filters/blur.hpp"
#include "filters/operations/convolution.hpp"
#include "registry/parameters.hpp"
#include <cmath>

void gaussianBlurFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int size = ctx.read(parameters::blurSize);
    const double sigma = ctx.read(parameters::gaussianSigma);
    std::vector<float> weights(size);
    double sum = 0;
    for (int i = 0; i < size; ++i) {
        const double distance = (i - size / 2) / sigma;
        weights[i] = std::exp(-0.5 * distance * distance);
        sum += weights[i];
    }
    for (auto& weight : weights) weight /= sum;
    applyConvolution(src, dst, Kernel::outerProduct(weights), convolutionConfig(ctx));
}
