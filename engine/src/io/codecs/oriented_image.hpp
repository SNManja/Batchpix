#pragma once
#include "core/image.hpp"
#include "../orientation.hpp"
#include "profiling/profile.hpp"

namespace image_io {
// Normalize orientation directly into the final image, without copying a second RGB plane.
template <class Sample>
image<float> orientedImage(const std::string& input_path, int w, int h, Sample sample) {
    const int orientation = [&] {
        profiling::Stage stage(&profiling::Record::orientation);
        return image_io::orientation(input_path);
    }();
    profiling::Stage unpack(&profiling::Record::unpack);
    const bool transpose = orientation >= 5;
    const bool flipX = orientation == 2 || orientation == 3 || orientation == 6 || orientation == 7;
    const bool flipY = orientation == 3 || orientation == 4 || orientation == 7 || orientation == 8;
    image<float> img;
    img.width = transpose ? h : w;
    img.height = transpose ? w : h;
    img.data.reserve(static_cast<size_t>(w) * h);
    for (int y = 0; y < img.height; ++y) {
        const int v = flipY ? img.height - 1 - y : y;
        for (int x = 0; x < img.width; ++x) {
            const int u = flipX ? img.width - 1 - x : x;
            const size_t row = transpose ? u : v;
            const size_t col = transpose ? v : u;
            sample(img, row * w + col);
        }
    }
    return img;
}
}
