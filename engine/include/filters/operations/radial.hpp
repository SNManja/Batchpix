#pragma once

#include "core/image.hpp"
#include <array>
#include <cmath>

// Pixel distances keep circles round even on non-square images.
struct RadialFrame {
    float cx, cy, halfDiagonal;

    RadialFrame(const image<float>& src, const std::array<float, 2>& center)
        : cx(center[0] * (src.width - 1)), cy(center[1] * (src.height - 1)),
          halfDiagonal(0.5f * std::hypot(float(src.width - 1), float(src.height - 1))) {
        if (halfDiagonal == 0) halfDiagonal = 1;
    }
};
