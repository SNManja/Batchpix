#include "core/linear_algebra_operations.hpp"
#include "filters/operations/convolution.hpp"
#include "filters/operations/kernel_decomposition.hpp"
#include "execution/parallel_for_rows.hpp"
#include "registry/parameters.hpp"

#include <limits>
#include <stdexcept>
#include <utility>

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
