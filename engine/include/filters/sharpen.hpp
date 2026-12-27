#pragma once

#include "filters/filter_context.hpp"

void sharpenFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void unsharpMaskFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
