#include "registrations/registration.hpp"

GroupParameter makeConvolutionalParams() {
    return GroupParameter("convolution", "Advanced settings", {
        parameters::stride.clone(),
        parameters::scale.clone(),
        parameters::offset.clone(),
        parameters::border.clone(),
        parameters::splitKernelEnabled.clone(),
    }, UIHint::Collapsible);
}

void initFilterRegistry(FilterRegistry& r) {
    registerColorFilters(r);
    registerBlurFilters(r);
    registerSharpenFilters(r);
    registerEdgesFilters(r);
    registerDitheringFilters(r);
    registerArtisticFilters(r);
    registerTransformFilters(r);
}
