#include "registration.hpp"
#include "filters/artistic.hpp"

void registerArtisticFilters(FilterRegistry& r) {
    {
        auto d = makeDescriptor<embossFilter>("emboss", "Emboss",
            "Give edges a raised appearance with diagonal highlights and shadows. Try Black & White first for a monochrome relief.");
        d->addCategory(FilterCategory::Artistic);
        d->addSection(makeConvolutionalParams());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<pixelateFilter>("pixelate", "Pixelate",
            "Replace each block with its average color while keeping the image dimensions. Combine with Posterize for a limited palette.");
        d->addCategory(FilterCategory::Artistic);
        d->addParam(parameters::pixelateSize.clone());
        d->addParam(parameters::pixelateAlpha.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<vignetteFilter>("vignette", "Vignette",
            "Darken or brighten the edges around a movable center.");
        d->addCategory(FilterCategory::Artistic);
        d->addParam(parameters::vignetteAmount.clone());
        d->addParam(parameters::vignetteRadius.clone());
        d->addParam(parameters::vignetteSoftness.clone());
        d->addParam(parameters::effectCenter.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<filmGrainFilter>("filmGrain", "Film Grain",
            "Add fine monochrome or colored noise. Choose a positive seed to keep the grain fixed during Live preview.");
        d->addCategory(FilterCategory::Artistic);
        d->addParam(parameters::grainAmount.clone());
        d->addParam(parameters::grainSeed.clone());
        d->addParam(parameters::monochrome.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<duotoneFilter>("duotone", "Duotone",
            "Map brightness between two linear RGB colors and mix with the input.");
        d->addCategory(FilterCategory::Artistic);
        d->addParam(parameters::shadows.clone());
        d->addParam(parameters::highlights.clone());
        d->addParam(parameters::duotoneAmount.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<chromaticAberrationFilter>("chromaticAberration", "Chromatic Aberration",
            "Shift red and blue in opposite directions away from the optical center. Green stays in place.");
        d->addCategory(FilterCategory::Artistic);
        d->addParam(parameters::aberrationAmount.clone());
        d->addParam(parameters::effectCenter.clone());
        d->addParam(parameters::extendAlpha.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<bloomFilter>("bloom", "Bloom",
            "Blur the excess brightness of highlights and add it back as a soft glow. Raise threshold for a subtler effect.");
        d->addCategory(FilterCategory::Artistic);
        d->addParam(parameters::bloomThreshold.clone());
        d->addParam(parameters::bloomSize.clone());
        d->addParam(parameters::bloomSigma.clone());
        d->addParam(parameters::bloomAmount.clone());
        d->addParam(parameters::extendAlpha.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<halftoneFilter>("halftone", "Halftone",
            "Simulate a monochrome print with black dots. Darker cells produce larger dots.");
        d->addCategory(FilterCategory::Artistic);
        d->addParam(parameters::dotSize.clone());
        d->addParam(parameters::dotAngle.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<gradientMapFilter>("gradientMap", "Gradient Map",
            "Map brightness to editable color stops. Move stops to change the tonal ranges.");
        d->addCategory(FilterCategory::Artistic);
#ifndef BATCHPIX_VALIDATOR_ONLY
        d->setPreparation(prepareGradientMap);
#endif
        d->addParam(parameters::gradientStops.clone());
        d->addParam(parameters::interpolation.clone());
        d->addParam(parameters::mappingContrast.clone());

        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<paletteMappingFilter>("paletteMapping", "Palette Mapping",
            "Replace each pixel with the closest color in your palette. Select a dithering strategy to soften transitions.");
        d->addCategory(FilterCategory::Dithering);
#ifndef BATCHPIX_VALIDATOR_ONLY
        d->setPreparation(preparePaletteMapping);
#endif
        d->addParam(parameters::mappingPalette.clone());
        d->addParam(parameters::mappingContrast.clone());
        d->addParam(parameters::dithering.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<crtFilter>("crt", "CRT Screen",
            "Add scanlines and RGB phosphor stripes. Apply after Palette Mapping or Gradient Map and inspect at full size.");
        d->addCategory(FilterCategory::Artistic);
        d->addParam(parameters::crtPitch.clone());
        d->addParam(parameters::crtLines.clone());
        d->addParam(parameters::crtMask.clone());
        r.addDescriptor(std::move(d));
    }
}
