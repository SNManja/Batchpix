#include "filters/artistic.hpp"
#include "filters/operations/color_math.hpp"
#include "filters/operations/gaussian.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"

void bloomFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const float threshold = ctx.read(parameters::bloomThreshold);
    const float amount = ctx.read(parameters::bloomAmount);
    const int size = ctx.resolve(parameters::bloomSize, src);
    const float sigma = ctx.resolve(parameters::bloomSigma, src);
    const bool extend = ctx.read(parameters::extendAlpha) && src.hasAlpha();
    image<float> bright(src.width, src.height);
    applyCoordinateTransform(src, bright, [threshold](const auto& input, auto& output, int x, int y) {
        const auto p = getPixelClamped(input, x, y);
        const float light = weightedGrey(p);
        setPixel(output, x, y, light > threshold ? p * ((1.f - threshold / light) * input.alphaAt(y * input.width + x)) : pixel<float>{});
    });
    applyConvolution(bright, dst, gaussianKernel(size, sigma));
    if (extend) dst.allocateAlpha();
    applyCoordinateTransform(src, dst, [amount, extend](const auto& input, auto& output, int x, int y) {
        auto& glow = output.data[y * output.width + x];
        const int i = y * output.width + x;
        const auto color = input.data[i];
        glow = glow * amount;
        if (!extend) {
            glow = color + glow;
            return;
        }
        // Use peak emitted intensity as coverage for the additive light.
        const float a = input.alphaAt(i);
        const float halo = clamp(std::max({glow.r, glow.g, glow.b}));
        const float coverage = a + (1.f - a) * halo;
        output.setAlpha(i, clamp(coverage));
        const auto light = color * a + glow;
        glow = coverage > 0 ? pixel<float>{light.r / coverage, light.g / coverage, light.b / coverage} : color;
    });
}
