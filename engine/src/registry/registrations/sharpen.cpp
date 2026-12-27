#include "registration.hpp"
#include "filters/sharpen.hpp"

void registerSharpenFilters(FilterRegistry& r) {
    {
        auto d = makeDescriptor<sharpenFilter>("sharpen", "Sharpen",
            "Boost differences from the four nearest neighbors. Use a low amount on noisy photographs to avoid harsh outlines.");
        d->addCategory(FilterCategory::BlurSharpen);
        d->addParam(parameters::sharpenAmount.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<unsharpMaskFilter>("unsharpMask", "Unsharp Mask",
            "Sharpen by adding the difference between the input and its Gaussian blur. Raise threshold to avoid sharpening noise.");
        d->addCategory(FilterCategory::BlurSharpen);
        d->addParam(parameters::detailSize.clone());
        d->addParam(parameters::gaussianSigma.clone());
        d->addParam(parameters::detailAmount.clone());
        d->addParam(parameters::detailThreshold.clone());
        r.addDescriptor(std::move(d));
    }
}
