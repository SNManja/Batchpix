#pragma once

#include "core/image.hpp"
#include <functional>

using coordinateFunction = std::function<void(const image<float>& src, image<float>& dst, int, int)>;
void applyPointTransform(const image<float>& src, image<float>& dst, coordinateFunction f);

inline void resizeToMatchSrc(const image<float>& src, image<float>& dst) {
    dst.width = src.width;
    dst.height = src.height;
    dst.data.resize(src.width * src.height);
}
