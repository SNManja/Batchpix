#include "registration.hpp"
#include "filters/dithering.hpp"

void registerDitheringFilters(FilterRegistry& r) {
    auto d = makeDescriptor<posterizeFilter>("posterize", "Posterize",
        "Quantize each channel with uniform or custom levels. Optionally apply Bayer, Halftone, Floyd-Steinberg or Atkinson.");
    d->addCategory(FilterCategory::Dithering);
    d->addParam(parameters::quantization.clone());
    d->addParam(parameters::perceptual.clone());
    d->addParam(parameters::dithering.clone());
#ifndef BATCHPIX_VALIDATOR_ONLY
    d->setPreparation(preparePosterize);
#endif
    r.addDescriptor(std::move(d));
}
