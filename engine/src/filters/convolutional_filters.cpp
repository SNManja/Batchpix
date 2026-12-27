#include "filter.h"
#include "execution/parallel_for_rows.hpp"
#include "core/linear_algebra_operations.hpp"
#include "registry/parameters.hpp"

#include <limits>
#include <stdexcept>
#include <utility>

Kernel::Kernel(Matrix values) : values_(std::move(values)) {
    if (size() == 0 || size() % 2 == 0)
        throw std::invalid_argument("Kernel size must be positive and odd");
    if (size() > std::numeric_limits<int>::max())
        throw std::invalid_argument("Kernel size exceeds the coordinate range");
    for (const auto& row : values_) {
        if (row.size() != size())
            throw std::invalid_argument("Kernel must be square");
    }
}

static SplitKernel splitKernel(const Kernel& k) {
    const auto n = k.size();
    const auto& values = k.values();
    SplitKernel sk;
    sk.rowValues.assign(1, std::vector<float>(n));
    sk.colValues.assign(n, std::vector<float>(1));

    float pivot = values[0][0];
    std::size_t pivotRow = 0;
    std::size_t pivotCol = 0;
    for (std::size_t i = 0; i < n; i++){
        for (std::size_t j = 0; j < n; j++) {
            if (std::abs(values[i][j]) > std::abs(pivot)) {
                pivot = values[i][j];
                pivotRow = i;
                pivotCol = j;
            }
        }
    }
    if (floatCmp(pivot, 0) == 0) {
        throw std::runtime_error("Max kernel absolute value is 0");
    }

    for (std::size_t j = 0; j < n; j++) sk.rowValues[0][j] = values[pivotRow][j] / pivot;

    for (std::size_t i = 0; i < n; i++) sk.colValues[i][0] = values[i][pivotCol];

    // sanity check
    const std::pair<std::size_t, std::size_t> probes[] = {
        {0, 0},
        {0, n-1},
        {n-1, 0},
        {n-1, n-1},
        {n/2, n/2}
    };

    for (auto [i, j] : probes) {
        float reconstructed = sk.colValues[i][0] * sk.rowValues[0][j];
        float original = values[i][j];
        if (!(floatCmp(reconstructed, original) == 0)) {
            throw std::runtime_error("Sanity check failed: kernel is not truly rank-1");
        }
    }
    return sk;
}

using GetPixelFunc = pixel<float> (*)(const image<float>&, int, int);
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

    auto convolutionOperation = [&](const image<float>& src, image<float>& dst,const Kernel::Matrix& kernelVector, const float opScale, const float opOffset, const int opStride) {
        int kernelWidth = kernelVector[0].size();
        int kernelHeight = kernelVector.size();
        int cy = kernelHeight/2; // Kernel center y
        int cx = kernelWidth/2; // Kernel center x

        return [&, opScale, opOffset, opStride, kernelWidth, kernelHeight, cy,cx](int y0, int y1) {
            for (int y = y0; y < y1; y++) {
                for (int x = 0; x < dst.width; x++) {
                    int inX = (x * opStride);
                    int inY = (y * opStride);
                    float newValueR = 0, newValueB = 0, newValueG = 0;
                        for (int i=0; i < kernelHeight; i++){
                            for (int j=0; j < kernelWidth; j++){
                                // !This function call without inlining may have performance loss
                                pixel<float> neigh = getPixStrat(src,inX+j-cx,inY+i-cy);
                                newValueR += (neigh.r) * kernelVector[i][j];
                                newValueG += (neigh.g) * kernelVector[i][j];
                                newValueB += (neigh.b) * kernelVector[i][j];
                            }
                        }
                        pixel<float> newPix = {(newValueR*opScale+opOffset), (newValueG*opScale+opOffset), (newValueB*opScale+opOffset)};
                        setPixel<float>(dst,x,y,newPix);
                    }
                } 
            };
    };



    if(!splitKernelEnabled || k <= 5 || !isRank1(kernel.values())){ // General case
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

void boxblurFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const convolutionConfig config(ctx);
    const int blurSize = ctx.read(parameters::blurSize);
    const float weight = 1.0f / (blurSize * blurSize);
    const Kernel k(Kernel::Matrix(blurSize, std::vector<float>(blurSize, weight)));
    applyConvolution(src, dst, k, config);
}

void sharpenFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const convolutionConfig config(ctx);

    float amountValue = ctx.read(parameters::sharpenAmount);
    //printf("Sharpening with amount: %f\n", amountValue);

    const Kernel k({
        {0, -amountValue, 0},
        {-amountValue, amountValue * 4.0f + 1.0f, -amountValue},
        {0, -amountValue, 0}
    });
    applyConvolution(src, dst, k, config);
}

void embossFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const convolutionConfig config(ctx);
    static const Kernel k({
        {-2, -1, 0},
        {-1, 1, 1},
        {0, 1, 2}
    });
    applyConvolution(src, dst, k, config);
}

void laplacianOfGaussianFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const convolutionConfig config(ctx);
    static const Kernel k({
        {0, 0, -1, 0, 0},
        {0, -1, -2, -1, 0},
        {-1, -2, 12, -2, -1},
        {0, -1, -2, -1, 0},
        {0, 0, -1, 0, 0}
    });
    applyConvolution(src, dst, k, config);
}

void motionblurFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const convolutionConfig config(ctx);
    static const Kernel k({
        {1/5.0, 0, 0, 0, 0},
        {0, 1/5.0, 0, 0, 0},
        {0, 0, 1/5.0, 0, 0},
        {0, 0, 0, 1/5.0, 0},
        {0, 0, 0, 0, 1/5.0}
    });
    applyConvolution(src, dst, k, config);
}
