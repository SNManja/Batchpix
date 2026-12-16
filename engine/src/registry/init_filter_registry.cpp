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

std::vector<std::shared_ptr<FilterParameterBase>> makeConvolutionalParams() {
    const convolutionConfig defaults{};
    return {
        std::make_shared<FilterParameter<int>>(
            "stride", defaults.stride,
            "Step size of the filter. Changes image size when different to 1.",
            IntRestriction(RestrictionMode::Strict, kMinStride)
        ),
        std::make_shared<FilterParameter<float>>(
            "scale", defaults.scale,
            "Scaling factor applied to the filter output.",
            FloatRestriction(RestrictionMode::Flex)
        ),
        std::make_shared<FilterParameter<float>>(
            "offset", defaults.offset,
            "Offset added to the filter output.",
            FloatRestriction(RestrictionMode::Flex)
        ),
        std::make_shared<FilterParameter<std::string>>(
            "border", defaults.borderStrategy,
            "Border strategy (clamp, wrap, mirror, constant).",
            StringRestriction(RestrictionMode::Strict, {"clamp", "wrap", "mirror", "constant"})
        ),
        std::make_shared<FilterParameter<bool>>(
            "splitKernelEnabled", defaults.splitKernelEnabled,
            "Enables or disables the use of split kernels for convolution.",
            BoolRestriction()
        )
    };
}

void initFilterRegistry(FilterRegistry& r) {

    // ── blur ──────────────────────────────────────────────────────────────
    {
        auto d = std::make_shared<FilterDescriptor>("blur", "Box blur. A simple blur.", boxblurFilter);
        d->addCategory(FilterCategory::Convolution);
        d->addParam(parameters::blurSize.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── invert ────────────────────────────────────────────────────────────
    {
        auto d = std::make_shared<FilterDescriptor>("invert", "Color inverter, also called negative filter.", invertFilter);
        d->addCategory(FilterCategory::Point);
        r.addDescriptor(std::move(d));
    }

    // ── threshold ─────────────────────────────────────────────────────────
    {
        auto d = std::make_shared<FilterDescriptor>("threshold", "Binarize the image.", thresholdingFilter);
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
        auto d = std::make_shared<FilterDescriptor>("bnw", "Classic black and white filter.", blackAndWhiteFilter);
        d->addCategory(FilterCategory::Point);
        r.addDescriptor(std::move(d));
    }

    // ── sepia ─────────────────────────────────────────────────────────────
    {
        auto d = std::make_shared<FilterDescriptor>("sepia", "Sepia filter. Gives a warm, brownish tone.", sepiaFilter);
        d->addCategory(FilterCategory::Point);
        r.addDescriptor(std::move(d));
    }

    // ── mirror ────────────────────────────────────────────────────────────
    {
        auto d = std::make_shared<FilterDescriptor>("mirror", "Mirrors the image. Flips it horizontally.", mirrorFilter);
        d->addCategory(FilterCategory::Geometric);
        r.addDescriptor(std::move(d));
    }

    // ── sharpen ───────────────────────────────────────────────────────────
    {
        auto d = std::make_shared<FilterDescriptor>("sharpen", "Sharpens the image. Makes borders more saturated.", sharpenFilter);
        d->addCategory(FilterCategory::Convolution);
        d->addParam(parameters::sharpenAmount.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── emboss ────────────────────────────────────────────────────────────
    {
        auto d = std::make_shared<FilterDescriptor>("emboss", "Emboss filter. Highlights edges and contours.", embossFilter);
        d->addCategory(FilterCategory::Convolution);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── lofg ──────────────────────────────────────────────────────────────
    {
        auto d = std::make_shared<FilterDescriptor>("lofg", "Laplacian of Gaussian filter. Edge detection.", laplacianOfGaussianFilter);
        d->addCategory(FilterCategory::Convolution);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── motionblur ────────────────────────────────────────────────────────
    {
        auto d = std::make_shared<FilterDescriptor>("motionblur", "Motion blur filter. Simulates the effect of motion blur.", motionblurFilter);
        d->addCategory(FilterCategory::Convolution);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── linearAdjustment ──────────────────────────────────────────────────
    {
        auto d = std::make_shared<FilterDescriptor>("linearAdjustment", "Applies a linear adjustment to the image colors.", linearAdjustment);
        d->addCategory(FilterCategory::Point);
        d->addParam(parameters::linearScale.clone());
        d->addParam(parameters::linearOffset.clone());
        r.addDescriptor(std::move(d));
    }

    // ── alphaBlending ─────────────────────────────────────────────────────
    {
        auto d = std::make_shared<FilterDescriptor>(
            "alphaBlending",
            "Blends the source image with a base image using alpha values per channel. Base image size must match source.",
            alphaBlending
        );
        d->addCategory(FilterCategory::Point);
        d->addParam(parameters::alpha.clone());
        r.addDescriptor(std::move(d));
    }

    // ── sobel ─────────────────────────────────────────────────────────────
    {
        auto d = std::make_shared<FilterDescriptor>(
            "sobel",
            "Sobel operator. Edge detection filter. Convolutional parameters apply to x and y passes.",
            sobelOperatorFilter
        );
        d->addCategory(FilterCategory::Gradient);
        d->addParam(parameters::greyscale.clone());
        d->addParam(parameters::scharr.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }

    // ── FSDithering ───────────────────────────────────────────────────────
    {
        auto d = std::make_shared<FilterDescriptor>(
            "FSDithering",
            "Floyd-Steinberg dithering. Reduces color depth by diffusing quantization error to neighboring pixels.",
            floydSteinbergFilter
        );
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
        auto d = std::make_shared<FilterDescriptor>(
            "bayerDithering",
            "Bayer dithering. Ordered dithering using a Bayer matrix. Good for gradients and smooth transitions.",
            bayerDitheringFilter
        );
        d->addCategory(FilterCategory::ErrorDiffusion);
        d->addParam(parameters::depth.clone());
        d->addParam(parameters::perceptual.clone());
        d->addParam(parameters::bayerLevels.clone());
        d->addParam(parameters::domain.clone());
        r.addDescriptor(std::move(d));
    }
}
