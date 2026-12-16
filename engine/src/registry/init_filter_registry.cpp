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
static auto makeDescriptor(std::string name, std::string description) {
#ifdef BATCHPIX_VALIDATOR_ONLY
    const auto implementation = [](const image<float>&, image<float>&, const filterContext&) {
        throw std::logic_error("The validator cannot execute image filters");
    };
#else
    const auto implementation = Function;
#endif
    return std::make_shared<FilterDescriptor>(std::move(name), std::move(description), implementation);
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
        auto d = makeDescriptor<boxblurFilter>("blur", "Box blur. A simple blur.");
        d->addCategory(FilterCategory::Convolution);
        d->addParam(parameters::blurSize.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── invert ────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<invertFilter>("invert", "Color inverter, also called negative filter.");
        d->addCategory(FilterCategory::Point);
        r.addDescriptor(std::move(d));
    }

    // ── threshold ─────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<thresholdingFilter>("threshold", "Binarize the image.");
        d->addCategory(FilterCategory::Point);
        d->addParam(parameters::maxVal.clone());
        d->addParam(parameters::minVal.clone());
        d->addParam(parameters::thresholdValue.clone());
        d->addParam(parameters::mode.clone());
        d->addParam(parameters::center.clone());
        r.addDescriptor(std::move(d));
    }

    // ── bnw ───────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<blackAndWhiteFilter>("bnw", "Classic black and white filter.");
        d->addCategory(FilterCategory::Point);
        r.addDescriptor(std::move(d));
    }

    // ── sepia ─────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<sepiaFilter>("sepia", "Sepia filter. Gives a warm, brownish tone.");
        d->addCategory(FilterCategory::Point);
        r.addDescriptor(std::move(d));
    }

    // ── mirror ────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<mirrorFilter>("mirror", "Mirrors the image. Flips it horizontally.");
        d->addCategory(FilterCategory::Geometric);
        r.addDescriptor(std::move(d));
    }

    // ── sharpen ───────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<sharpenFilter>("sharpen", "Sharpens the image. Makes borders more saturated.");
        d->addCategory(FilterCategory::Convolution);
        d->addParam(parameters::sharpenAmount.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── emboss ────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<embossFilter>("emboss", "Emboss filter. Highlights edges and contours.");
        d->addCategory(FilterCategory::Convolution);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── lofg ──────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<laplacianOfGaussianFilter>("lofg", "Laplacian of Gaussian filter. Edge detection.");
        d->addCategory(FilterCategory::Convolution);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── motionblur ────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<motionblurFilter>("motionblur", "Motion blur filter. Simulates the effect of motion blur.");
        d->addCategory(FilterCategory::Convolution);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── linearAdjustment ──────────────────────────────────────────────────
    {
        auto d = makeDescriptor<linearAdjustment>("linearAdjustment", "Applies a linear adjustment to the image colors.");
        d->addCategory(FilterCategory::Point);
        d->addParam(parameters::linearScale.clone());
        d->addParam(parameters::linearOffset.clone());
        r.addDescriptor(std::move(d));
    }

    // ── alphaBlending ─────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<alphaBlending>("alphaBlending", "Blends the source image with a base image using alpha values per channel. Base image size must match source.");
        d->addCategory(FilterCategory::Point);
        d->addParam(parameters::alpha.clone());
        r.addDescriptor(std::move(d));
    }

    // ── sobel ─────────────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<sobelOperatorFilter>("sobel", "Sobel operator. Edge detection filter. Convolutional parameters apply to x and y passes.");
        d->addCategory(FilterCategory::Gradient);
        d->addParam(parameters::greyscale.clone());
        d->addParam(parameters::scharr.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── FSDithering ───────────────────────────────────────────────────────
    {
        auto d = makeDescriptor<floydSteinbergFilter>("FSDithering", "Floyd-Steinberg dithering. Reduces color depth by diffusing quantization error to neighboring pixels.");
        d->addCategory(FilterCategory::ErrorDiffusion);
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
        auto d = makeDescriptor<bayerDitheringFilter>("bayerDithering", "Bayer dithering. Ordered dithering using a Bayer matrix. Good for gradients and smooth transitions.");
        d->addCategory(FilterCategory::ErrorDiffusion);
        d->addParam(parameters::depth.clone());
        d->addParam(parameters::perceptual.clone());
        d->addParam(parameters::bayerLevels.clone());
        d->addParam(parameters::domain.clone());
        r.addDescriptor(std::move(d));
    }
}
