#include "registry/init_filter_registry.hpp"
#include "registry/filter_registry.hpp"
#include "registry/filter_descriptor.hpp"
#include "registry/parameters.hpp"
#include "registry/filter_restrictions.hpp"
#include "filters/color.hpp"
#include "filters/blur.hpp"
#include "filters/sharpen.hpp"
#include "filters/artistic.hpp"
#include "filters/edges.hpp"
#include "filters/transform.hpp"
#include "filters/blending.hpp"
#include "filters/dithering.hpp"

#include <utility>
#include <memory>
#include <string>
#include <vector>

// The Node build uses the same catalog without linking the pixel algorithms.
template<auto Function>
static auto makeDescriptor(std::string name, std::string displayName, std::string description) {
#ifdef BATCHPIX_VALIDATOR_ONLY
    const auto implementation = [](const image<float>&, image<float>&, const filterContext&) {
        throw std::logic_error("The validator cannot execute image filters");
    };
#else
    const auto implementation = Function;
#endif
    return std::make_shared<FilterDescriptor>(std::move(name), std::move(displayName), std::move(description), implementation);
}

std::vector<std::shared_ptr<FilterParameterBase>> makeConvolutionalParams() {
    return {
        parameters::stride.clone(),
        parameters::scale.clone(),
        parameters::offset.clone(),
        parameters::border.clone(),
        parameters::splitKernelEnabled.clone(),
    };
}

void initFilterRegistry(FilterRegistry& r) {

    // ── blur ──────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<boxblurFilter>("blur", "Box Blur",
            "Average a square neighborhood to soften detail. Try a small size before edge detection to suppress fine texture.");
        d->addCategory(FilterCategory::BlurSharpen);
        d->addParam(parameters::blurSize.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── invert ────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<invertFilter>("invert", "Invert",
            "Reverse each channel to create a negative. Apply after Threshold to swap black and white.");
        d->addCategory(FilterCategory::ColorTone);
        r.addDescriptor(std::move(d));
    }

    // ── threshold ─────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<thresholdingFilter>("threshold", "Threshold",
            "Produce two tones by testing brightness or distance from a reference value. Follow Sobel to isolate strong outlines.");
        d->addCategory(FilterCategory::Dithering);
        d->addParam(parameters::maxVal.clone());
        d->addParam(parameters::minVal.clone());
        d->addParam(parameters::thresholdValue.clone());
        d->addParam(parameters::mode.clone());
        d->addParam(parameters::center.clone());
        r.addDescriptor(std::move(d));
    }

    // ── bnw ───────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<blackAndWhiteFilter>("bnw", "Black & White",
            "Convert color to continuous shades of gray. Use before dithering for a monochrome print or use Threshold for just two tones.");
        d->addCategory(FilterCategory::ColorTone);
        r.addDescriptor(std::move(d));
    }

    // ── sepia ─────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<sepiaFilter>("sepia", "Sepia",
            "Give the image warm brown tones. Follow with Alpha Blending to bring some of the original colors back.");
        d->addCategory(FilterCategory::ColorTone);
        r.addDescriptor(std::move(d));
    }

    // ── mirror ────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<mirrorFilter>("mirror", "Flip",
            "Flip left to right or top to bottom without changing dimensions.");
        d->addCategory(FilterCategory::Transform);
        d->addParam(parameters::flipDirection.clone());
        r.addDescriptor(std::move(d));
    }

    // ── sharpen ───────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<sharpenFilter>("sharpen", "Sharpen",
            "Boost differences from the four nearest neighbors. Use a low amount on noisy photographs to avoid harsh outlines.");
        d->addCategory(FilterCategory::BlurSharpen);
        d->addParam(parameters::sharpenAmount.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── emboss ────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<embossFilter>("emboss", "Emboss",
            "Give edges a raised appearance with diagonal highlights and shadows. Try Black & White first for a monochrome relief.");
        d->addCategory(FilterCategory::Artistic);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── lofg ──────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<laplacianOfGaussianFilter>("lofg", "Laplacian of Gaussian",
            "Highlight rapid changes using a fixed 5 x 5 kernel. Try scale 0.1 and offset 0.5 to see both sides of edges in gray.");
        d->addCategory(FilterCategory::EdgeDetection);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── motionblur ────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<motionblurFilter>("motionblur", "Motion Blur",
            "Average five pixels along a fixed diagonal from top left to bottom right. Apply again for a wider trail.");
        d->addCategory(FilterCategory::BlurSharpen);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── linearAdjustment ──────────────────────────────────────────────────
    {
        auto d = makeDescriptor<linearAdjustment>("linearAdjustment", "Linear Adjustment",
            "Multiply each channel by scale, add offset and clip to 0 through 1. Use small changes to avoid losing shadow or highlight detail.");
        d->addCategory(FilterCategory::ColorTone);
        d->addParam(parameters::linearScale.clone());
        d->addParam(parameters::linearOffset.clone());
        r.addDescriptor(std::move(d));
    }

    // ── alphaBlending ─────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<alphaBlending>("alphaBlending", "Alpha Blending",
            "Mix the current result with the original input. Place after an effect to soften it. Both images must have the same dimensions.");
        d->addCategory(FilterCategory::Blending);
        d->addParam(parameters::alpha.clone());
        r.addDescriptor(std::move(d));
    }

    // ── sobel ─────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<sobelOperatorFilter>("sobel", "Sobel",
            "Combine horizontal and vertical gradients into an edge map. Bright lines indicate stronger changes. Try scale 0.25 for more detail.");
        d->addCategory(FilterCategory::EdgeDetection);
        d->addParam(parameters::greyscale.clone());
        d->addParam(parameters::scharr.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── FSDithering ───────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<floydSteinbergFilter>("FSDithering", "Floyd-Steinberg Dithering",
            "Spread rounding errors to neighboring pixels for less regular texture than Bayer. Try depth 2 after Black & White for a print effect.");
        d->addCategory(FilterCategory::Dithering);
        d->addParam(parameters::depth.clone());
        d->addParam(parameters::perceptual.clone());
        d->addParam(parameters::diffusionAmount.clone());
        d->addParam(parameters::noise.clone());
        d->addParam(parameters::serpentine.clone());
        d->addParam(parameters::domain.clone());
        r.addDescriptor(std::move(d));
    }

    // ── bayerDithering ────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<bayerDitheringFilter>("bayerDithering", "Bayer Dithering",
            "Simulate intermediate tones with a repeating dot pattern. Adjust depth for the number of tones and levels for the pattern size.");
        d->addCategory(FilterCategory::Dithering);
        d->addParam(parameters::depth.clone());
        d->addParam(parameters::perceptual.clone());
        d->addParam(parameters::bayerLevels.clone());
        d->addParam(parameters::domain.clone());
        r.addDescriptor(std::move(d));
    }
}
