#include "registry/init_filter_registry.hpp"
#include "registry/filter_registry.hpp"
#include "registry/filter_descriptor.hpp"
#include "registry/parameters.hpp"
#include "registry/filter_restrictions.hpp"
#include "filter.h"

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
            "Soften details by averaging the colors in a square around each pixel.");
        d->addCategory(FilterCategory::BlurSharpen);
        d->addParam(parameters::blurSize.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── invert ────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<invertFilter>("invert", "Invert",
            "Reverse each color channel to create a photographic negative.");
        d->addCategory(FilterCategory::ColorTone);
        r.addDescriptor(std::move(d));
    }

    // ── threshold ─────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<thresholdingFilter>("threshold", "Threshold",
            "Reduce the image to two tones using a brightness threshold.");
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
            "Convert colors to shades of gray while preserving differences in brightness.");
        d->addCategory(FilterCategory::ColorTone);
        r.addDescriptor(std::move(d));
    }

    // ── sepia ─────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<sepiaFilter>("sepia", "Sepia",
            "Give the image a warm brown tint reminiscent of an old photograph.");
        d->addCategory(FilterCategory::ColorTone);
        r.addDescriptor(std::move(d));
    }

    // ── mirror ────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<mirrorFilter>("mirror", "Flip Horizontal",
            "Swap the left and right sides of the image.");
        d->addCategory(FilterCategory::Transform);
        r.addDescriptor(std::move(d));
    }

    // ── sharpen ───────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<sharpenFilter>("sharpen", "Sharpen",
            "Increase contrast along edges to bring out fine details.");
        d->addCategory(FilterCategory::BlurSharpen);
        d->addParam(parameters::sharpenAmount.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── emboss ────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<embossFilter>("emboss", "Emboss",
            "Turn contours into highlights and shadows for a raised relief effect.");
        d->addCategory(FilterCategory::Artistic);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── lofg ──────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<laplacianOfGaussianFilter>("lofg", "Laplacian of Gaussian",
            "Find edges by detecting rapid changes in brightness after smoothing.");
        d->addCategory(FilterCategory::EdgeDetection);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── motionblur ────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<motionblurFilter>("motionblur", "Motion Blur",
            "Smear details in one direction to simulate movement.");
        d->addCategory(FilterCategory::BlurSharpen);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── linearAdjustment ──────────────────────────────────────────────────
    {
        auto d = makeDescriptor<linearAdjustment>("linearAdjustment", "Linear Adjustment",
            "Adjust colors by scaling channel values and adding an offset.");
        d->addCategory(FilterCategory::ColorTone);
        d->addParam(parameters::linearScale.clone());
        d->addParam(parameters::linearOffset.clone());
        r.addDescriptor(std::move(d));
    }

    // ── alphaBlending ─────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<alphaBlending>("alphaBlending", "Alpha Blending",
            "Mix the current result with the original image using separate red, green and blue weights.");
        d->addCategory(FilterCategory::Blending);
        d->addParam(parameters::alpha.clone());
        r.addDescriptor(std::move(d));
    }

    // ── sobel ─────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<sobelOperatorFilter>("sobel", "Sobel",
            "Highlight edges using horizontal and vertical brightness changes. Enable Scharr for an alternative edge operator.");
        d->addCategory(FilterCategory::EdgeDetection);
        d->addParam(parameters::greyscale.clone());
        d->addParam(parameters::scharr.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── FSDithering ───────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<floydSteinbergFilter>("FSDithering", "Floyd-Steinberg Dithering",
            "Simulate more tones by spreading rounding errors to nearby pixels.");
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
            "Use a repeating pattern of dots to approximate smooth tones with fewer color levels.");
        d->addCategory(FilterCategory::Dithering);
        d->addParam(parameters::depth.clone());
        d->addParam(parameters::perceptual.clone());
        d->addParam(parameters::bayerLevels.clone());
        d->addParam(parameters::domain.clone());
        r.addDescriptor(std::move(d));
    }
}
