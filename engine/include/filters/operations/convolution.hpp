#pragma once

#include "filters/filter_context.hpp"
#include "filters/operations/kernel.hpp"

inline constexpr int kMinStride = 1;
struct convolutionConfig
{
    float scale = 1.0f;
    float offset = 0.0f;
    const int stride = 1;
    std::string borderStrategy = "clamp";
    bool blurAlpha = false;
    bool splitKernelEnabled = true; // Mainly for comparison and testing

    convolutionConfig() = default;
    convolutionConfig(const filterContext& ctx, const image<float>& src);
};

void applyConvolution(const image<float>& src, image<float>& dst, const Kernel& kernel, const convolutionConfig& config={},
                      std::vector<float>* alphaResponse = nullptr);

// Same coordinates as the RGB sampler. Constant padding is opaque black.
float sampleAlpha(const image<float>& src, int x, int y, const std::string& border);

using GetPixelFunc = pixel<float> (*)(const image<float>&, int, int);
GetPixelFunc getPixelFunction(const std::string& borderStrategy);
