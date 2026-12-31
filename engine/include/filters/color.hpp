#pragma once

#include "filters/basic_filter.hpp"

BasicFilter prepareThreshold(const filterContext& ctx);

inline const float kDefaultThresholdCenter = std::pow(0.5f, 1.0f / 2.2f);
void invertFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void blackAndWhiteFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void sepiaFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void thresholdingFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void linearAdjustment(const image<float>& src, image<float>& dst, const filterContext& ctx);
void saturationFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void gammaFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void whiteBalanceFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
