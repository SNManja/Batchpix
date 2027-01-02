#include "filters/sharpen.hpp"
#include "filters/operations/gaussian.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"
#include <cmath>

void unsharpMaskFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int size = ctx.resolve(parameters::detailSize, src);
    const float sigma = ctx.resolve(parameters::gaussianSigma, src);
    const float amount = ctx.read(parameters::detailAmount);
    const float threshold = ctx.read(parameters::detailThreshold);
    applyConvolution(src, dst, gaussianKernel(size, sigma));
    auto sharpen = [=](float value, float blur) {
        const float detail = value - blur;
        return std::abs(detail) > threshold ? value + amount * detail : value;
    };
    applyCoordinateTransform(src, dst, [sharpen](const auto& input, auto& output, int x, int y) {
        const auto p = getPixelClamped(input, x, y);
        auto& q = output.data[y * output.width + x];
        q = {sharpen(p.r, q.r), sharpen(p.g, q.g), sharpen(p.b, q.b)};
    });
}
