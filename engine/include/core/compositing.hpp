#pragma once
#include "core/pixel.hpp"

namespace compositing {
// Straight RGB, in linear light, over an opaque background.
inline pixel<float> overBackground(pixel<float> color, float opacity, pixel<float> background) {
    return color * opacity + background * (1.f - opacity);
}
}
