#pragma once

#include "filters/filter_context.hpp"

void laplacianOfGaussianFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void sobelOperatorFilter(const image<float>& src, image<float>& dst,const filterContext& cfg);
