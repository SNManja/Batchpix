#include "filters/color.hpp"
#include "filters/artistic.hpp"
#include "filters/operations/point_transform.hpp"
#include <catch2/catch_test_macros.hpp>
#include <cstring>

namespace {
// Round each product separately even if the test compiler permits FMA.
float weighted(pixel<float> p, double r, double g, double b) {
    volatile double red = r * p.r, green = g * p.g, blue = b * p.b;
    return float(red + green + blue);
}

float blend(float a, float b, float t) {
    volatile float left = (1.f - t) * a, right = t * b;
    return left + right;
}

struct RestoreThreads {
    int previous = execution::rowThreads;
    ~RestoreThreads() { execution::rowThreads = previous; }
};

bool sameBits(const float& a, const float& b) {
    return std::memcmp(&a, &b, sizeof(float)) == 0;
}
}

TEST_CASE("Coordinate transforms validate dimensions and visit the right coordinates", "[filters]") {
    RestoreThreads restore;
    execution::rowThreads = 3;
    image<float> src(7, 5), dst(5, 7);
    auto copy = [](const auto& input, auto& output, int x, int y) {
        output.data[y * input.width + x] = {float(x), float(y), 1.f};
    };
    REQUIRE_THROWS_AS(applyCoordinateTransform(src, dst, copy), std::invalid_argument);
    resizeToMatchSrc(src, dst);
    applyCoordinateTransform(src, dst, copy);
    for (int i = 0; i < 35; ++i) {
        REQUIRE(dst.data[i].r == i % 7);
        REQUIRE(dst.data[i].g == i / 7);
        REQUIRE(dst.data[i].b == 1.f);
    }
}

TEST_CASE("RGB transforms preserve scalar float bits across row boundaries", "[filters]") {
    RestoreThreads restore;
    for (int threads : {1, 3}) {
        execution::rowThreads = threads;
        for (int width : {1, 7, 8, 9, 17, 33}) {
            CAPTURE(width, threads);
            image<float> src(width, 5), dst;
            for (size_t i = 0; i < src.data.size(); ++i)
                src.data[i] = {float(i % 17) / 16, float(i % 11) / 10, float(i % 7) / 6};

            src.data[0] = {-0.25f, -0.f, 1.25f};
            src.data[1] = {0.5f, 0.5f, 0.5f};
            src.data[2] = src.data[1];

            auto check = [&](const char* name, auto filter, const json& params, auto reference) {
                CAPTURE(name);
                const json step = {{"params", params}};
                filter(src, dst, filterContext(step));
                REQUIRE(dst.width == width);
                REQUIRE(dst.height == src.height);
                REQUIRE(dst.data.size() == src.data.size());
                for (size_t i = 0; i < src.data.size(); ++i) {
                    CAPTURE(i);
                    const auto expected = reference(src.data[i]);
                    const auto& actual = dst.data[i];
                    REQUIRE(sameBits(actual.r, expected.r));
                    REQUIRE(sameBits(actual.g, expected.g));
                    REQUIRE(sameBits(actual.b, expected.b));
                }
            };
            check("invert", invertFilter, {}, [](pixel<float> p) {
                return pixel<float>{1 - p.r, 1 - p.g, 1 - p.b};
            });
            check("linear", linearAdjustment, {{"scale", 1.2f}, {"offset", -0.05f}}, [](pixel<float> p) {
                auto adjust = [](float v) {
                    volatile float product = v * 1.2f;
                    return clamp(product - 0.05f);
                };
                return pixel<float>{adjust(p.r), adjust(p.g), adjust(p.b)};
            });
            auto grey = [](pixel<float> p) {
                return weighted(p, 0.299, 0.587, 0.114);
            };
            check("grayscale", blackAndWhiteFilter, {}, [&](pixel<float> p) {
                const float g = grey(p);
                return pixel<float>{g, g, g};
            });
            check("saturation", saturationFilter, {{"amount", 1.25f}}, [&](pixel<float> p) {
                const float g = grey(p);
                auto adjust = [g](float v) {
                    volatile float delta = 1.25f * (v - g);
                    return g + delta;
                };
                return pixel<float>{adjust(p.r), adjust(p.g), adjust(p.b)};
            });
            check("gamma", gammaFilter, {{"gamma", 1.4f}}, [](pixel<float> p) {
                auto adjust = [](float v) {
                    return std::copysign(std::pow(std::abs(v), 1.f / 1.4f), v);
                };
                return pixel<float>{adjust(p.r), adjust(p.g), adjust(p.b)};
            });
            check("white balance", whiteBalanceFilter, {{"temperature", 0.5f}, {"tint", -1.f}},
                  [](pixel<float> p) { return pixel<float>{p.r, p.g * 2.f, p.b * 0.5f}; });
            check("sepia", sepiaFilter, {{"amount", 0.7f}}, [](pixel<float> p) {
                return pixel<float>{
                    blend(p.r, clamp(weighted(p, 0.393, 0.769, 0.189)), 0.7f),
                    blend(p.g, clamp(weighted(p, 0.349, 0.686, 0.168)), 0.7f),
                    blend(p.b, clamp(weighted(p, 0.272, 0.534, 0.131)), 0.7f)
                };
            });
            check("duotone", duotoneFilter, {{"amount", 0.7f}, {"shadows", {0.1f, 0.2f, 0.3f}},
                  {"highlights", {0.9f, 0.8f, 0.7f}}}, [&](pixel<float> p) {
                const float t = clamp(grey(p));
                return pixel<float>{
                    blend(p.r, blend(0.1f, 0.9f, t), 0.7f),
                    blend(p.g, blend(0.2f, 0.8f, t), 0.7f),
                    blend(p.b, blend(0.3f, 0.7f, t), 0.7f)
                };
            });
            check("threshold", thresholdingFilter, {{"threshold", 0.5f}}, [&](pixel<float> p) {
                const float tone = grey(p) > 0.5f ? 1.f : 0.f;
                return pixel<float>{tone, tone, tone};
            });
            check("magnitude", thresholdingFilter, {{"threshold", 0.25f},
                  {"mode", {{"type", "magnitude"}, {"params", {{"center", 0.5f}}}}},
                  {"outputRange", {{"minVal", 0.9f}, {"maxVal", 0.1f}}}}, [&](pixel<float> p) {
                const float tone = std::abs(grey(p) - 0.5f) > 0.25f ? 0.1f : 0.9f;
                return pixel<float>{tone, tone, tone};
            });
        }
    }
}
