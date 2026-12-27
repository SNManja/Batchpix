#include "registration.hpp"
#include "filters/blending.hpp"

void registerBlendingFilters(FilterRegistry& r) {
    {
        auto d = makeDescriptor<alphaBlending>("alphaBlending", "Alpha Blending",
            "Mix the current result with the original input. Place after an effect to soften it. Both images must have the same dimensions.");
        d->addCategory(FilterCategory::Blending);
        d->requireOriginalSize();
        d->addParam(parameters::alpha.clone());
        r.addDescriptor(std::move(d));
    }
}
