#include <catch2/catch_test_macros.hpp>
#include "filters/edges.hpp"

TEST_CASE("Sobel and Scharr combine both axes without changing the source", "[kernel]") {
    image<float> src(7, 7);
    for (int y = 0; y < 7; ++y) {
        for (int x = 0; x < 7; ++x) {
            const float a = x >= 4 ? 1.f : 0.f;
            const float b = y >= 4 ? 1.f : 0.f;
            src.data[y * 7 + x] = {a, b, a + b};
        }
    }
    const auto before = src;
    image<float> dst;
    for (bool scharr : {false, true}) {
        for (bool grey : {false, true}) {
            const json step = {{"filter", "sobel"}, {"params", {
                {"greyscale", grey}, {"scharr", scharr}, {"stride", 2}
            }}};
            sobelOperatorFilter(src, dst, {step, src});
            REQUIRE(src == before);
            REQUIRE(dst.width == 4);
            REQUIRE(dst.height == 4);
            const float peak = scharr ? 16.f : 4.f;
            const auto p = dst.data[2 * dst.width + 2];
            if (grey) {
                REQUIRE(p.r == p.g);
                REQUIRE(p.g == p.b);
                REQUIRE(std::abs(p.r - peak * std::hypot(0.413f, 0.701f)) < 1e-5f);
            } else {
                REQUIRE(p.r == peak);
                REQUIRE(p.g == peak);
                REQUIRE(p.b == peak * std::sqrt(2.f));
            }
        }
    }
}
