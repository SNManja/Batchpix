#pragma once

#include "filters/filter_context.hpp"

void embossFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void pixelateFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void vignetteFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void filmGrainFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void duotoneFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void chromaticAberrationFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void bloomFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void halftoneFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void retroConsoleFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void crtFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
