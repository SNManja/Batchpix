#include "registration.hpp"
#include "filters/transform.hpp"

void registerTransformFilters(FilterRegistry& r) {
    {
        auto d = makeDescriptor<mirrorFilter>("mirror", "Flip",
            "Flip left to right or top to bottom without changing dimensions.");
        d->addCategory(FilterCategory::Transform);
        d->addParam(parameters::flipDirection.clone());
        r.addDescriptor(std::move(d));
    }
}
