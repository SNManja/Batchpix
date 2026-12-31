#include "registration.hpp"
#include "filters/edges.hpp"

void registerEdgesFilters(FilterRegistry& r) {
    {
        auto d = makeDescriptor<laplacianOfGaussianFilter>("lofg", "Laplacian of Gaussian",
            "Highlight rapid changes using a fixed 5 x 5 kernel. Try scale 0.1 and offset 0.5 to see both sides of edges in gray.");
        d->addCategory(FilterCategory::EdgeDetection);
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        d->addParam(parameters::includeAlphaEdges.clone());
        r.addDescriptor(std::move(d));
    }
    {
        auto d = makeDescriptor<sobelOperatorFilter>("sobel", "Sobel",
            "Combine horizontal and vertical gradients into an edge map. Bright lines indicate stronger changes. Try scale 0.25 for more detail.");
        d->addCategory(FilterCategory::EdgeDetection);
        d->addParam(parameters::greyscale.clone());
        d->addParam(parameters::scharr.clone());
        for (auto& p : makeConvolutionalParams()) d->addParam(p);
        d->addParam(parameters::includeAlphaEdges.clone());
        r.addDescriptor(std::move(d));
    }
}
