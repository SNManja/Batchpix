#include "filters/color.hpp"
#include "filters/operations/point_transform.hpp"
#include <catch2/catch_test_macros.hpp>
#include <cstring>

namespace {
struct RestoreThreads {
    int previous = execution::rowThreads;
    ~RestoreThreads() { execution::rowThreads = previous; }
};

bool sameBits(const float& a, const float& b) {
    return std::memcmp(&a, &b, sizeof(float)) == 0;
}
}

TEST_CASE("Point transforms validate dimensions and visit the right coordinates", "[filters]") {
    RestoreThreads restore;
    execution::rowThreads = 3;
    image<float> src(7, 5), dst(5, 7);
    auto copy = [](const auto& input, auto& output, int x, int y) {
        output.data[y * input.width + x] = {float(x), float(y), 1.f};
    };
    REQUIRE_THROWS_AS(applyPointTransform(src, dst, copy), std::invalid_argument);
    resizeToMatchSrc(src, dst);
    applyPointTransform(src, dst, copy);
    for (int i = 0; i < 35; ++i) {
        REQUIRE(dst.data[i].r == i % 7);
        REQUIRE(dst.data[i].g == i / 7);
        REQUIRE(dst.data[i].b == 1.f);
    }
}

TEST_CASE("RGB transforms preserve scalar float bits across row boundaries", "[filters]") {
    RestoreThreads restore;
    const json step = {{"params", {{"scale", 1.2f}, {"offset", -0.05f}, {"amount", 1.25f}}}};
    const filterContext ctx(step);
    for (int threads : {1, 3}) {
        execution::rowThreads = threads;
        for (int width : {1, 7, 8, 9, 17, 33}) {
            CAPTURE(width, threads);
            image<float> src(width, 5), dst;
            for (size_t i = 0; i < src.data.size(); ++i)
                src.data[i] = {float(i % 17) / 16, float(i % 11) / 10, float(i % 7) / 6};

            auto check = [&](auto filter, auto reference) {
                filter(src, dst, ctx);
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
            check(invertFilter, [](pixel<float> p) {
                return pixel<float>{1 - p.r, 1 - p.g, 1 - p.b};
            });
            check(linearAdjustment, [](pixel<float> p) {
                auto adjust = [](float v) {
                    volatile float product = v * 1.2f;
                    return clamp(product - 0.05f);
                };
                return pixel<float>{adjust(p.r), adjust(p.g), adjust(p.b)};
            });
            auto grey = [](pixel<float> p) {
                volatile double red = 0.299 * p.r, green = 0.587 * p.g, blue = 0.114 * p.b;
                return float(red + green + blue);
            };
            check(blackAndWhiteFilter, [&](pixel<float> p) {
                const float g = grey(p);
                return pixel<float>{g, g, g};
            });
            check(saturationFilter, [&](pixel<float> p) {
                const float g = grey(p);
                auto adjust = [g](float v) {
                    volatile float delta = 1.25f * (v - g);
                    return g + delta;
                };
                return pixel<float>{adjust(p.r), adjust(p.g), adjust(p.b)};
            });
        }
    }
}
