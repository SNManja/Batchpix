#include "registration.hpp"
#include "filters/dithering.hpp"

void registerDitheringFilters(FilterRegistry& r) {
    {
        auto d = makeDescriptor<floydSteinbergFilter>("FSDithering", "Floyd-Steinberg Dithering",
            "Spread rounding errors to neighboring pixels for less regular texture than Bayer. Try depth 2 after Black & White for a print effect.");
        d->addCategory(FilterCategory::Dithering);
        d->addParam(parameters::depth.clone());
        d->addParam(parameters::perceptual.clone());
        d->addParam(parameters::diffusionAmount.clone());
        d->addParam(parameters::noise.clone());
        d->addParam(parameters::noiseSeed.clone());
        d->addParam(parameters::serpentine.clone());
        d->addParam(parameters::domain.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<bayerDitheringFilter>("bayerDithering", "Bayer Dithering",
            "Simulate intermediate tones with a repeating dot pattern. Adjust depth for the number of tones and levels for the pattern size.");
        d->addCategory(FilterCategory::Dithering);
        d->addParam(parameters::depth.clone());
        d->addParam(parameters::perceptual.clone());
        d->addParam(parameters::bayerLevels.clone());
        d->addParam(parameters::domain.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<posterizeFilter>("posterize", "Posterize",
            "Round each channel to a limited set of levels without adding a dither pattern. Try depth 4 for flat color bands.");
        d->addCategory(FilterCategory::Dithering);
        d->addParam(parameters::depth.clone());
        d->addParam(parameters::perceptual.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<atkinsonFilter>("atkinson", "Atkinson Dithering",
            "Send one eighth of the rounding error to each of six neighbors for stronger light and dark regions.");
        d->addCategory(FilterCategory::Dithering);
        d->addParam(parameters::depth.clone());
        d->addParam(parameters::perceptual.clone());
        d->addParam(parameters::diffusionAmount.clone());
        d->addParam(parameters::noise.clone());
        d->addParam(parameters::noiseSeed.clone());
        d->addParam(parameters::serpentine.clone());
        d->addParam(parameters::domain.clone());
        r.addDescriptor(std::move(d));
    }
}
