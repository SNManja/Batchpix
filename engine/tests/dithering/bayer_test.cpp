#include <cmath>
#include <catch2/catch_test_macros.hpp>
#include "filters/dithering.hpp"

TEST_CASE("Bayer repeats the 2x2 pattern and rounds ties down without changing the source", "[dithering]") {
    // Thresholds are 1/8, 5/8 on the first row and 7/8, 3/8 on the second.
    image<float> src(3, 2), dst;
    for (auto& p : src.data) p = {0.125f, 0.5f, 0.875f};
    const auto before = src;
    const json step = {{"filter", "posterize"}, {"params", {
        {"dithering",{{"type","bayer"},{"params",{{"levels",1}}}}}, {"perceptual", false}
    }}};
    posterizeFilter(src, dst, {step});

    const image<float> expected(3, 2, {
        {0, 1, 1}, {0, 0, 1}, {0, 1, 1},
        {0, 0, 0}, {0, 1, 1}, {0, 0, 0}
    });
    REQUIRE(src == before);
    REQUIRE(dst == expected);
}

TEST_CASE("Bayer applies gamma before quantization and reverses it afterwards", "[dithering]") {
    image<float> src(1, 1), dst;
    src.data.front() = {-1.f, 0.25f, 2.f};
    const auto before = src;
    const json step = {{"filter", "posterize"}, {"params", {
        {"dithering",{{"type","bayer"},{"params",{{"levels",1}}}}},
        {"quantization",{{"type","uniform"},{"params",{{"depth",3},{"domain","clamp"}}}}}, {"perceptual", true}
    }}};
    posterizeFilter(src, dst, {step});

    REQUIRE(src == before);
    REQUIRE(dst.data.front().r == 0.f);
    REQUIRE(std::abs(dst.data.front().g - std::pow(0.5f, 2.2f)) < 1e-6f);
    REQUIRE(dst.data.front().b == 1.f);
}
