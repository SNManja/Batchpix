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
}
