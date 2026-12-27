#include "registrations/registration.hpp"

std::vector<std::shared_ptr<FilterParameterBase>> makeConvolutionalParams() {
    return {
        parameters::stride.clone(),
        parameters::scale.clone(),
        parameters::offset.clone(),
        parameters::border.clone(),
        parameters::splitKernelEnabled.clone(),
    };
}

void initFilterRegistry(FilterRegistry& r) {
    registerColorFilters(r);
    registerBlurFilters(r);
    registerSharpenFilters(r);
    registerEdgesFilters(r);
    registerDitheringFilters(r);
    registerArtisticFilters(r);
    registerTransformFilters(r);
    registerBlendingFilters(r);
}
