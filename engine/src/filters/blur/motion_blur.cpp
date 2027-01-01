#include "filters/blur.hpp"
#include "filters/operations/convolution.hpp"
#include "registry/parameters.hpp"
#include <cmath>

void motionblurFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int size = ctx.resolve(parameters::motionSize, src);
    const double angle = ctx.read(parameters::motionAngle);
    const double radians = angle * std::acos(-1.0) / 180;
    const bool steep = angle > 45 && angle < 135;
    const int radius = size / 2;
    double slope = steep ? std::cos(radians) / std::sin(radians) : std::tan(radians);
    if (angle == 45 || angle == 135) slope = angle == 45 ? 1 : -1;
    if (angle == 90 || angle == 180) slope = 0;

    // One sample per position along the dominant axis, split across its neighbors.
    Kernel::Matrix weights(size, std::vector<float>(size));
    for (int i = 0; i < size; ++i) {
        const double pos = std::clamp(radius + (i - radius) * slope, 0., double(size - 1));
        const int j = static_cast<int>(pos);
        const double fraction = pos - j;
        auto add = [&](int offset, double weight) {
            weights[steep ? i : offset][steep ? offset : i] += weight / size;
        };
        add(j, 1 - fraction);
        if (fraction > 0) add(j + 1, fraction);
    }
    convolutionConfig config(ctx, src);
    config.blurAlpha = ctx.read(parameters::blurAlpha);
    applyConvolution(src, dst, Kernel(std::move(weights)), config);
}
