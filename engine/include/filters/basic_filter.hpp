#pragma once

#include "filters/filter_context.hpp"

using BasicFilter = std::function<void(const image<float>&,image<float>&, const filterContext&)>;
