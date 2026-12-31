#pragma once

#include <vector>
#include <memory>
#include "registry/filter_descriptor.hpp"
#include "registry/filter_parameter.hpp"
#include "registry/filter_restrictions.hpp"

// Forward declaration — implementación en engine/src/registry/init_filter_registry.cpp
class FilterRegistry;

GroupParameter makeConvolutionalParams();
void initFilterRegistry(FilterRegistry& r);
