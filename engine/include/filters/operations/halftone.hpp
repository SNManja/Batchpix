#pragma once
#include "filters/operations/point_transform.hpp"
#include <cmath>
#include <stdexcept>
#include <limits>
#include <cstdint>
#include <unordered_map>

namespace dithering {
struct Screen {
    enum class Shape { Circle, Square, Diamond, Line };
    struct Cell { double cx, cy; int center; uint64_t key; };
    int size;
    double cosine, sine;
    Shape shape;

    Screen(int spacing, float degrees, const std::string& name);
    Cell cellAt(int x, int y, int width, int height) const;
    double distance(double dx, double dy) const;
};

template<class Q>
void halftone(const image<float>& src, image<float>& dst, const Q& q, const Screen& screen, float amount) {
    using Signal = decltype(q.encode(pixel<float>{}));
    using Sum = std::conditional_t<std::is_same_v<Signal, float>, double, pixel<double>>;
    struct Mean { Sum sum{}; double weight = 0; };
    std::unordered_map<uint64_t, Mean> fallback;
    // Only cells whose center is invisible need a coverage-weighted sample.
    if (src.hasAlpha()) {
        for (int y = 0; y < src.height; ++y) {
            for (int x = 0; x < src.width; ++x) {
                const int i = y * src.width + x;
                const float alpha = src.alphaAt(i);
                if (!alpha) continue;
                const auto cell = screen.cellAt(x, y, src.width, src.height);
                if (src.alphaAt(cell.center)) continue;
                auto& mean = fallback[cell.key];
                mean.sum += Sum(q.encode(src.data[i]) * alpha);
                mean.weight += alpha;
            }
        }
    }
    applyCoordinateTransform(src, dst, [&](const auto& input, auto& output, int x, int y) {
        const auto cell = screen.cellAt(x, y, input.width, input.height);
        Signal value{};
        if (input.alphaAt(cell.center)) {
            value = q.encode(input.data[cell.center]);
        } else if (const auto it = fallback.find(cell.key); it != fallback.end()) {
            value = Signal(it->second.sum * (1.0 / it->second.weight));
        }
        if (amount < 1.f) value = value * amount + q.encode(input.data[y * input.width + x]) * (1.f - amount);
        const double distance = screen.distance(x - cell.cx, y - cell.cy);
        setPixel(output, x, y, q.screen(value, distance, amount));
    });
}
} // namespace dithering
