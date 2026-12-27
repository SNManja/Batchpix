#pragma once

#include "core/pixel.hpp"

inline float weightedGrey(const pixel<float>& p) {
    return 0.299 * p.r + 0.587 * p.g + 0.114 * p.b;
}

inline pixel<float> mixPixels(pixel<float> a, pixel<float> b, float amount) {
    return (1.f - amount) * a + amount * b;
}
