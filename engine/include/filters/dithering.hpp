#pragma once

#include "filters/filter_context.hpp"

void floydSteinbergFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
inline constexpr int kDefaultBayerLevels = 2;
inline constexpr int kMinBayerLevels = 1;
inline constexpr int kMaxBayerLevels = 8;
void bayerDitheringFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void posterizeFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void atkinsonFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
