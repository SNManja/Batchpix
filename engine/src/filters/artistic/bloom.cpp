#include "filters/artistic.hpp"
#include "filters/operations/color_math.hpp"
#include "filters/operations/gaussian.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void bloomFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const float threshold = ctx.read(parameters::bloomThreshold);
    const float amount = ctx.read(parameters::bloomAmount);
    const int size = ctx.read(parameters::bloomSize);
    const float sigma = ctx.read(parameters::bloomSigma);
    image<float> bright(src.width, src.height);
    applyPointTransform(src, bright, [threshold](const auto& input, auto& output, int x, int y) {
        const auto p = getPixelClamped(input, x, y);
        const float light = weightedGrey(p);
        setPixel(output, x, y, light > threshold ? p * (1.f - threshold / light) : pixel<float>{});
    });
    applyConvolution(bright, dst, gaussianKernel(size, sigma));
    applyPointTransform(src, dst, [amount](const auto& input, auto& output, int x, int y) {
        auto& glow = output.data[y * output.width + x];
        glow = getPixelClamped(input, x, y) + glow * amount;
    });
}
