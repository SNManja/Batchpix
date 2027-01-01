#pragma once
#include "filters/basic_filter.hpp"
#include "filters/operations/point_transform.hpp"
#include "execution/parallel_for_rows.hpp"
#include "registry/parameters.hpp"
#include <optional>
#include <random>
#include "filters/operations/halftone.hpp"

namespace dithering {
// The reconstructed signal may differ from the color written to the image.
template<class Signal> struct Sample {
    pixel<float> color;
    Signal value;
};

struct Tap { int dx, dy; float weight; };
struct Plan {
    float amount = 0, noise = 0;
    LengthValue size{1};
    int seed = 0;
    bool serpentine = false;
    struct ScreenSettings { float angle; std::string shape; };
    std::optional<ScreenSettings> screen;
    std::vector<Tap> taps;
    std::vector<std::vector<float>> matrix;
};
Plan prepare(const SelectedOption& choice);

template<class Q>
void diffuse(const image<float>& src, image<float>& dst, const Q& q, const Plan& plan) {
    std::optional<std::mt19937> generator;
    if (plan.noise > 0)
        generator.emplace(plan.seed == 0 ? std::random_device{}() : static_cast<unsigned>(plan.seed));

    // Atkinson reaches two rows ahead. Keep scratch local to this image.
    using Signal = decltype(q.encode(pixel<float>{}));
    const int w = src.width;
    std::vector<Signal> rows(3 * std::size_t(w));
    auto row = [&](int y) { return rows.data() + (y % 3) * w; };
    int loaded = 0;
    for (int y = 0; y < src.height; ++y) {
        while (loaded < src.height && loaded <= y + 2) {
            for (int x = 0; x < w; ++x)
                row(loaded)[x] = q.encode(src.data[loaded * w + x]);
            ++loaded;
        }
        const int direction = plan.serpentine && y % 2 ? -1 : 1;
        for (int i = 0; i < w; ++i) {
            const int x = direction == 1 ? i : w - 1 - i;
            const auto input = q.limit(row(y)[x]);
            const auto sample = q.quantize(input, 0.f);
            dst.data[y * w + x] = sample.color;
            const auto error = input - sample.value;
            float factor = 1.f;
            if (generator) {
                const float unit = ((*generator)() >> 8) * 0x1p-24f;
                factor += (2.f * unit - 1.f) * plan.noise;
            }
            const float coverage = src.alphaAt(y * w + x);
            if (coverage == 0) continue;
            for (const auto& tap : plan.taps) {
                const int tx = x + direction * tap.dx, ty = y + tap.dy;
                if (tx < 0 || tx >= w || ty >= src.height) continue;
                const float visible = coverage * src.alphaAt(ty * w + tx);
                row(ty)[tx] += error * (plan.amount * (factor * tap.weight) * visible);
            }
        }
    }
}

template<class Q>
BasicFilter compose(Q q, Plan plan) {
    return [q = std::move(q), plan = std::move(plan)]
           (const image<float>& src, image<float>& dst, const filterContext&) {
        resizeToMatchSrc(src, dst);
        const Length length(src.width, src.height);
        if (plan.screen) {
            const int spacing = parameters::dotSize.restriction().resolve(plan.size, length);
            const Screen screen(spacing, plan.screen->angle, plan.screen->shape);
            return halftone(src, dst, q, screen, plan.amount);
        }
        if (!plan.taps.empty()) return diffuse(src, dst, q, plan);
        const int side = int(plan.matrix.size());
        const int size = side ? parameters::ditherSize.restriction().resolve(plan.size, length) : 1;
        parallelForRows(src.height, 0, [&](int first, int last) {
            for (int y = first; y < last; ++y) {
                const auto* in = src.data.data() + y * src.width;
                auto* out = dst.data.data() + y * src.width;
                for (int x = 0; x < src.width; ++x) {
                    if (x && (!side || x % size) && in[x] == in[x - 1]) {
                        out[x] = out[x - 1];
                        continue;
                    }
                    const float bias = side ? plan.matrix[y / size % side][x / size % side] : 0.f;
                    out[x] = q.quantize(q.encode(in[x]), bias).color;
                }
            }
        });
    };
}
} // namespace dithering
