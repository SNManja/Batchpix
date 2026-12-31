#pragma once
#include "filters/basic_filter.hpp"

inline constexpr int kDefaultBayerLevels = 2;
inline constexpr int kMinBayerLevels = 1;
inline constexpr int kMaxBayerLevels = 8;
BasicFilter preparePosterize(const filterContext& ctx);
void posterizeFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
