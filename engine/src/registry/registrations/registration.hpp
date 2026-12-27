#pragma once

#include "registry/init_filter_registry.hpp"
#include "registry/filter_registry.hpp"
#include "registry/filter_descriptor.hpp"
#include "registry/parameters.hpp"
#include "registry/filter_restrictions.hpp"

#include <utility>
#include <memory>
#include <string>
#include <vector>

// The Node build uses the same catalog without linking the pixel algorithms.
template<auto Function>
static auto makeDescriptor(std::string name, std::string displayName, std::string description) {
#ifdef BATCHPIX_VALIDATOR_ONLY
    const auto implementation = [](const image<float>&, image<float>&, const filterContext&) {
        throw std::logic_error("The validator cannot execute image filters");
    };
#else
    const auto implementation = Function;
#endif
    return std::make_shared<FilterDescriptor>(std::move(name), std::move(displayName), std::move(description), implementation);
}


void registerColorFilters(FilterRegistry& r);
void registerBlurFilters(FilterRegistry& r);
void registerSharpenFilters(FilterRegistry& r);
void registerEdgesFilters(FilterRegistry& r);
void registerDitheringFilters(FilterRegistry& r);
void registerArtisticFilters(FilterRegistry& r);
void registerTransformFilters(FilterRegistry& r);
void registerBlendingFilters(FilterRegistry& r);
