#pragma once

#include <initializer_list>
#include "filters/filter_context.hpp"

struct DiffusionTap {
    int dx, dy;
    float weight;
};

void diffuseError(const image<float>& src, image<float>& dst, const filterContext& ctx,
                  std::initializer_list<DiffusionTap> taps);
