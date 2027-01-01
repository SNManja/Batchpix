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



float sampleAlpha(const image<float>& src, int x, int y, const std::string& border) {
    if (x < 0 || y < 0 || x >= src.width || y >= src.height) {
        if (border == "constant") return 1.f;
        if (border == "mirror") {
            x = mirrorCoordinate(x, src.width);
            y = mirrorCoordinate(y, src.height);
        } else if (border == "wrap") {
            x = (x % src.width + src.width) % src.width;
            y = (y % src.height + src.height) % src.height;
        } else {
            x = std::clamp(x, 0, src.width - 1);
            y = std::clamp(y, 0, src.height - 1);
        }
    }
    return src.alphaAt(y * src.width + x);
}

void applyConvolution(const image<float>& src, image<float>& dst, const Kernel& kernel,
                      const convolutionConfig& config, std::vector<float>* alphaResponse) {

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

    if (src.hasAlpha() && (stride > 1 || config.blurAlpha)) dst.allocateAlpha();
    if (alphaResponse) alphaResponse->resize(dst.data.size());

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

        float total = 0;
        bool smoothing = true;
        for (const auto& tap : taps) {
            total += tap.weight;
            if (tap.weight < 0) smoothing = false;
        }
        smoothing = smoothing && total > 0;
        return [&, taps = std::move(taps), gain, bias, step, total, smoothing](int first, int last) {
            for (int y = first; y < last; ++y) {
                for (int x = 0; x < output.width; ++x) {
                    pixel<float> sum{};
                    const int sx = x * step, sy = y * step;
                    if (!input.hasAlpha()) {
                        for (const auto& tap : taps)
                            sum += getPixStrat(input, sx + tap.dx, sy + tap.dy) * tap.weight;
                    } else {
                        const int index = y * output.width + x;
                        const auto center = input.data[sy * input.width + sx];
                        float coverage = 0;
                        for (const auto& tap : taps) {
                            const int u = sx + tap.dx, v = sy + tap.dy;
                            const auto p = getPixStrat(input, u, v);
                            const float a = sampleAlpha(input, u, v, config.borderStrategy);
                            coverage += a * tap.weight;
                            // Signed kernels use the center color for missing coverage.
                            sum += smoothing ? p * (a * tap.weight)
                                             : (a == 1.f ? p : center + (p - center) * a) * tap.weight;
                        }
                        if (smoothing) {
                            // Split factors need not sum to one. Keep the intermediate
                            // coverage normalized and retain the RGB gain of each pass.
                            if (taps.size() == 1 && taps.front().dx == 0 && taps.front().dy == 0)
                                sum = center * total;
                            else if (coverage > 0 && coverage != total)
                                sum = {sum.r / coverage * total, sum.g / coverage * total, sum.b / coverage * total};
                            if (coverage == 0) sum = center * total;
                        }
                        if (output.hasAlpha()) {
                            const bool filtered = &output != &dst || config.blurAlpha;
                            output.setAlpha(index, filtered && smoothing ? clamp(coverage / total)
                                : src.alphaAt(sy * src.width + sx));
                        }
                        if (alphaResponse) (*alphaResponse)[index] = coverage * gain;
                    }
                    setPixel(output, x, y, pixel<float>{sum.r * gain + bias,
                                                        sum.g * gain + bias,
                                                        sum.b * gain + bias});
                }
            }
        };
    };

    if(!splitKernelEnabled || k <= 5 || alphaResponse || (!kernel.isOuterProduct() && !isRank1(kernel.values()))){ // General case
        parallelForRows(dst.height, 0, convolutionOperation(src, dst, kernel.values(), scale, offset,stride));
    } else{ // Split kernel
        SplitKernel split_kernel = splitKernel(kernel);
        image<float> temp;
        temp.width = src.width;
        temp.height = src.height;
        temp.data.resize(temp.width * temp.height);
        if (src.hasAlpha()) temp.allocateAlpha();

        parallelForRows(temp.height, 0, convolutionOperation(src, temp, split_kernel.rowValues, 1.0f, 0.0f, 1));
        parallelForRows(dst.height, 0, convolutionOperation(temp, dst, split_kernel.colValues, scale, offset, stride));
    }
}

convolutionConfig::convolutionConfig(const filterContext& ctx, const image<float>& src)
    : scale(ctx.read(parameters::scale)),
      offset(ctx.read(parameters::offset)),
      stride(ctx.resolve(parameters::stride, src)),
      borderStrategy(ctx.read(parameters::border)),
      splitKernelEnabled(ctx.read(parameters::splitKernelEnabled)) {}
