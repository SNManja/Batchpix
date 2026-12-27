#pragma once

#include "filters/filter_context.hpp"

void boxblurFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void motionblurFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void gaussianBlurFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void medianFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
