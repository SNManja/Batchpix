#include "registration.hpp"
#include "filters/color.hpp"

void registerColorFilters(FilterRegistry& r) {
    {
        auto d = makeDescriptor<invertFilter>("invert", "Invert",
            "Reverse each channel to create a negative. Apply after Threshold to swap black and white.");
        d->addCategory(FilterCategory::ColorTone);
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<thresholdingFilter>("threshold", "Threshold",
            "Produce two tones by testing brightness or distance from a reference value. Follow Sobel to isolate strong outlines.");
        d->addCategory(FilterCategory::Dithering);
        d->addParam(parameters::outputRange.clone());
        d->addParam(parameters::thresholdValue.clone());
        d->addParam(parameters::mode.clone());
        d->addParam(parameters::dithering.clone());
#ifndef BATCHPIX_VALIDATOR_ONLY
        d->setPreparation(prepareThreshold);
#endif
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<blackAndWhiteFilter>("bnw", "Black & White",
            "Convert color to continuous shades of gray. Use before dithering for a monochrome print or use Threshold for just two tones.");
        d->addCategory(FilterCategory::ColorTone);
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<sepiaFilter>("sepia", "Sepia",
            "Give the image warm brown tones. Reduce amount to keep more of the input colors.");
        d->addParam(parameters::sepiaAmount.clone());
        d->addCategory(FilterCategory::ColorTone);
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<linearAdjustment>("linearAdjustment", "Linear Adjustment",
            "Multiply each channel by scale, add offset and clip to 0 through 1. Use small changes to avoid losing shadow or highlight detail.");
        d->addCategory(FilterCategory::ColorTone);
        d->addParam(parameters::linearScale.clone());
        d->addParam(parameters::linearOffset.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<saturationFilter>("saturation", "Saturation",
            "Control color intensity by moving each channel toward or away from grayscale.");
        d->addCategory(FilterCategory::ColorTone);
        d->addParam(parameters::saturationAmount.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<gammaFilter>("gamma", "Gamma",
            "Adjust midtone brightness while preserving black and white. A gamma of 1 leaves the image unchanged.");
        d->addCategory(FilterCategory::ColorTone);
        d->addParam(parameters::gammaValue.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<whiteBalanceFilter>("whiteBalance", "White Balance",
            "Correct color casts with relative RGB gains. Both controls are neutral at 0. Strong corrections can clip highlights.");
        d->addCategory(FilterCategory::ColorTone);
        d->addParam(parameters::temperature.clone());
        d->addParam(parameters::tint.clone());
        r.addDescriptor(std::move(d));
    }
}
