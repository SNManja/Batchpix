#include "registration.hpp"
#include "filters/artistic.hpp"

void registerArtisticFilters(FilterRegistry& r) {
    {
        auto d = makeDescriptor<embossFilter>("emboss", "Emboss",
            "Give edges a raised appearance with diagonal highlights and shadows. Try Black & White first for a monochrome relief.");
        d->addCategory(FilterCategory::Artistic);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        r.addDescriptor(std::move(d));
    }
}
