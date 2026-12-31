#include "filters/artistic.hpp"
#include "filters/operations/color_math.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"
#include <cmath>
#include <cstdint>
#include <unordered_map>

void halftoneFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int size = ctx.read(parameters::dotSize);
    const double angle = ctx.read(parameters::dotAngle) * std::acos(-1.0) / 180;
    const double c = std::cos(angle), s = std::sin(angle);
    struct Cell { double cx, cy; int center; uint64_t key; };
    auto cellAt = [&](int x, int y) {
        const int u = std::lround((x * c + y * s) / size);
        const int v = std::lround((y * c - x * s) / size);
        const double cx = u * size * c - v * size * s, cy = u * size * s + v * size * c;
        const int ix = std::clamp(int(std::lround(cx)), 0, src.width - 1);
        const int iy = std::clamp(int(std::lround(cy)), 0, src.height - 1);
        return Cell{cx, cy, iy * src.width + ix, (uint64_t(uint32_t(u)) << 32) | uint32_t(v)};
    };

    // Only cells with a missing center need a fallback. Finish collecting them
    // before the workers start reading the table.
    struct Mean { double light = 0, weight = 0; };
    std::unordered_map<uint64_t, Mean> fallback;
    if (src.hasAlpha()) {
        for (int y = 0; y < src.height; ++y) {
            for (int x = 0; x < src.width; ++x) {
                const int i = y * src.width + x;
                const float a = src.alphaAt(i);
                if (!a) continue;
                const auto cell = cellAt(x, y);
                if (src.alphaAt(cell.center) > 0) continue;
                auto& mean = fallback[cell.key];
                mean.light += a * weightedGrey(src.data[i]);
                mean.weight += a;
            }
        }
    }
    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, [&](const auto& input, auto& output, int x, int y) {
        const auto cell = cellAt(x, y);
        float light = weightedGrey(input.data[cell.center]);
        if (input.hasAlpha() && !input.alphaAt(cell.center)) {
            const auto it = fallback.find(cell.key);
            light = it == fallback.end() ? 0.f : float(it->second.light / it->second.weight);
        }
        light = clamp(light);
        const double dx = x - cell.cx, dy = y - cell.cy;
        const float value = light == 0 || dx * dx + dy * dy < (1 - light) * size * size * 0.5 ? 0.f : 1.f;
        setPixel(output, x, y, pixel<float>{value, value, value});
    });
}
