#include "registration.hpp"
#include "filters/blur.hpp"

void registerBlurFilters(FilterRegistry& r) {
    {
        auto d = makeDescriptor<boxblurFilter>("blur", "Box Blur",
            "Average a square neighborhood to soften detail. Try a small size before edge detection to suppress fine texture.");
        d->addCategory(FilterCategory::BlurSharpen);
        d->addParam(parameters::blurSize.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<motionblurFilter>("motionblur", "Motion Blur",
            "Average five pixels along a fixed diagonal from top left to bottom right. Apply again for a wider trail.");
        d->addCategory(FilterCategory::BlurSharpen);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<gaussianBlurFilter>("gaussianBlur", "Gaussian Blur",
            "Soften fine detail with a normalized Gaussian kernel. Nearby pixels contribute more than distant ones. Try size 7 and sigma 1.");
        d->addCategory(FilterCategory::BlurSharpen);
        d->addParam(parameters::blurSize.clone());
        d->addParam(parameters::gaussianSigma.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }
}
