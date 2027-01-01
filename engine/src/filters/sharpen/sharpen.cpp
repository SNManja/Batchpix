#include "filters/sharpen.hpp"
#include "filters/operations/convolution.hpp"
#include "registry/parameters.hpp"

void sharpenFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const convolutionConfig config(ctx, src);

    float amountValue = ctx.read(parameters::sharpenAmount);
    //printf("Sharpening with amount: %f\n", amountValue);

    const Kernel k({
        {0, -amountValue, 0},
        {-amountValue, amountValue * 4.0f + 1.0f, -amountValue},
        {0, -amountValue, 0}
    });
    applyConvolution(src, dst, k, config);
}
