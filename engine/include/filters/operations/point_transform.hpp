#pragma once

#include "core/image.hpp"
#include "execution/parallel_for_rows.hpp"
#include <stdexcept>

inline void resizeToMatchSrc(const image<float>& src, image<float>& dst) {
    dst.width = src.width;
    dst.height = src.height;
    dst.data.resize(src.width * src.height);
}

// Keep the callable visible to the optimizer. parallelForRows joins before returning.
template <class Fn>
void applyCoordinateTransform(const image<float>& src, image<float>& dst, Fn&& transform) {
    if (src.height != dst.height || src.width != dst.width) {
        throw std::invalid_argument("Source and destination images must have the same dimensions");
    }
    parallelForRows(dst.height, 0, [&](int y0, int y1) {
        for (int y = y0; y < y1; ++y) {
            for (int x = 0; x < src.width; ++x) {
                transform(src, dst, x, y);
            }
        }
    });
}

// Independent RGB transforms need neither coordinates nor per-pixel boundary checks.
template <class Fn>
void applyPixelTransform(const image<float>& src, image<float>& dst, Fn&& transform) {
    resizeToMatchSrc(src, dst);
    const size_t width = src.width;
    const auto* input = src.data.data();
    auto* output = dst.data.data();
    parallelForRows(src.height, 0, [=, &transform](int y0, int y1) {
        for (size_t i = y0 * width; i < y1 * width; ++i) {
            output[i] = transform(input[i]);
        }
    });
}
