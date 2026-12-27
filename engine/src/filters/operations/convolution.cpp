#include "core/linear_algebra_operations.hpp"
#include "filters/operations/convolution.hpp"
#include "filters/operations/kernel_decomposition.hpp"
#include "execution/parallel_for_rows.hpp"
#include "registry/parameters.hpp"

#include <limits>
#include <stdexcept>
#include <utility>

GetPixelFunc getPixelFunction(const std::string& borderStrategy) {
    //printf("Using strategy: %s (if valid)\n", borderStrategy.c_str());
    if (borderStrategy == "clamp") {
        return getPixelClamped;
    }
    if (borderStrategy == "wrap") {
        return getPixelWrapped;
    }
    if (borderStrategy == "mirror") {
        return getPixelMirrored;
    }
    if (borderStrategy == "constant") {
        return getPixelConstant;
    }
    printf("Invalid strategy, defaulting to clamp\n");
    return getPixelClamped; // Default to clamp
}



void applyConvolution(const image<float>& src, image<float>& dst, const Kernel& kernel, const convolutionConfig& config){

    float scale = config.scale;
    float offset = config.offset;
    const int stride = config.stride;
    bool splitKernelEnabled = config.splitKernelEnabled;
    GetPixelFunc getPixStrat = getPixelFunction(config.borderStrategy);

    const int k = static_cast<int>(kernel.size());

    const int kernelCenter = k / 2;
    int padding = kernelCenter;
    int outW = ((int)((src.width-k+2*padding))/stride)+1;
    int outH = ((int)((src.height-k+2*padding))/stride)+1;
    dst.width = outW;
    dst.height = outH;
    dst.data.resize(outW * outH);

    auto convolutionOperation = [&](const image<float>& input, image<float>& output,
                                    const Kernel::Matrix& weights, float gain, float bias, int step) {
        // A motion trail touches at most two samples per row or column.
        // Keep row-major accumulation order while skipping empty kernel positions.
        struct Tap { int dx, dy; float weight; };
        std::vector<Tap> taps;
        const int height = static_cast<int>(weights.size());
        const int width = static_cast<int>(weights.front().size());
        for (int i = 0; i < height; ++i)
            for (int j = 0; j < width; ++j)
                if (weights[i][j] != 0.f)
                    taps.push_back({j - width / 2, i - height / 2, weights[i][j]});

        return [&, taps = std::move(taps), gain, bias, step](int first, int last) {
            for (int y = first; y < last; ++y) {
                for (int x = 0; x < output.width; ++x) {
                    pixel<float> sum{};
                    for (const auto& tap : taps)
                        sum += getPixStrat(input, x * step + tap.dx, y * step + tap.dy) * tap.weight;
                    setPixel(output, x, y, pixel<float>{sum.r * gain + bias,
                                                        sum.g * gain + bias,
                                                        sum.b * gain + bias});
                }
            }
        };
    };

    if(!splitKernelEnabled || k <= 5 || (!kernel.isOuterProduct() && !isRank1(kernel.values()))){ // General case
        parallelForRows(dst.height, 0, convolutionOperation(src, dst, kernel.values(), scale, offset,stride));
    } else{ // Split kernel
        SplitKernel split_kernel = splitKernel(kernel);
        image<float> temp;
        temp.width = src.width;
        temp.height = src.height;
        temp.data.resize(temp.width * temp.height);

        parallelForRows(temp.height, 0, convolutionOperation(src, temp, split_kernel.rowValues, 1.0f, 0.0f, 1));
        parallelForRows(dst.height, 0, convolutionOperation(temp, dst, split_kernel.colValues, scale, offset, stride));
    }
}

convolutionConfig::convolutionConfig(const filterContext& ctx)
    : scale(ctx.read(parameters::scale)),
      offset(ctx.read(parameters::offset)),
      stride(ctx.read(parameters::stride)),
      borderStrategy(ctx.read(parameters::border)),
      splitKernelEnabled(ctx.read(parameters::splitKernelEnabled)) {}
