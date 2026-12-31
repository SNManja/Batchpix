#include "registration.hpp"
#include "filters/blur.hpp"

void registerBlurFilters(FilterRegistry& r) {
    {
        auto d = makeDescriptor<boxblurFilter>("blur", "Box Blur",
            "Average a square neighborhood to soften detail. Try a small size before edge detection to suppress fine texture.");
        d->addCategory(FilterCategory::BlurSharpen);
        d->addParam(parameters::blurSize.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        d->addParam(parameters::blurAlpha.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<motionblurFilter>("motionblur", "Motion Blur",
            "Average samples along a line. Adjust the length and angle to simulate camera motion.");
        d->addCategory(FilterCategory::BlurSharpen);
        d->addParam(parameters::motionSize.clone());
        d->addParam(parameters::motionAngle.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        d->addParam(parameters::blurAlpha.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<gaussianBlurFilter>("gaussianBlur", "Gaussian Blur",
            "Soften fine detail with a normalized Gaussian kernel. Nearby pixels contribute more than distant ones. Try size 7 and sigma 1.");
        d->addCategory(FilterCategory::BlurSharpen);
        d->addParam(parameters::blurSize.clone());
        d->addParam(parameters::gaussianSigma.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        d->addParam(parameters::blurAlpha.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<medianFilter>("median", "Median",
            "Replace each channel with its neighborhood median. Remove isolated dark and bright specks while retaining edges.");
        d->addCategory(FilterCategory::BlurSharpen);
        d->addParam(parameters::medianSize.clone());
        d->addParam(parameters::border.clone());
        d->addParam(parameters::filterAlpha.clone());
        r.addDescriptor(std::move(d));
    }
}
