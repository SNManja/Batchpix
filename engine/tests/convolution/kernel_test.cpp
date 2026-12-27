#include "filters/edges.hpp"
#include <catch2/catch_test_macros.hpp>
#include <cmath>
#include <limits>
#include "filters/blur.hpp"
#include "filters/operations/convolution.hpp"
#include "validation/pipeline_validator.hpp"

TEST_CASE("Kernel owns a nonempty square matrix with an odd side", "[kernel]") {
    REQUIRE_THROWS_AS(Kernel(Kernel::Matrix{}), std::invalid_argument);
    REQUIRE_THROWS_AS(Kernel(Kernel::Matrix(2, std::vector<float>(2))), std::invalid_argument);
    REQUIRE_THROWS_AS(Kernel(Kernel::Matrix(3, std::vector<float>(5))), std::invalid_argument);
    REQUIRE_THROWS_AS(Kernel(Kernel::Matrix{{1,2,3}, {4,5}, {6,7,8}}), std::invalid_argument);

    // The blur resource limit is independent of the internal size representation.
    Kernel::Matrix matrix(257, std::vector<float>(257));
    matrix[256][256] = 42;
    const Kernel k(std::move(matrix));
    REQUIRE(k.size() == 257);
    REQUIRE(k.values().back().back() == 42);
}

TEST_CASE("Blur size is bounded before allocation in batches and direct calls", "[kernel]") {
    const auto& registry = getFilterRegistry();
    const PipelineValidator validator(registry);
    const auto rule = registry.toJson().at("blur").at("params").at("size").at("restriction");
    REQUIRE(rule.at("max") == 255);
    REQUIRE(rule.at("oddOnly") == true);
    image<float> src(1, 1), dst;
    for (int size : {-1, 0, 1, 2, 3, 254, 255, 256, 257, std::numeric_limits<int>::max()}) {
        CAPTURE(size);
        const json step = {{"filter","blur"}, {"params", {{"size", size}}}};
        const bool valid = size == 1 || size == 3 || size == 255;
        REQUIRE(validator.validatePipeline(json::array({step})).isValid() == valid);
        if (!valid) REQUIRE_THROWS_AS(boxblurFilter(src, dst, {step, src}), std::invalid_argument);
    }
}

TEST_CASE("Mirror padding repeats when the kernel exceeds the image", "[kernel]") {
    REQUIRE(mirrorCoordinate(-7, 4) == 1);
    REQUIRE(mirrorCoordinate(8, 4) == 2);
    REQUIRE(mirrorCoordinate(127, 1) == 0);
    image<float> src(1, 1), dst;
    src.data[0] = {0.25f, 0.5f, 1.0f};
    for (bool split : {false, true}) {
        const json step = {{"filter", "blur"}, {"params", {
            {"size", 255}, {"border", "mirror"}, {"splitKernelEnabled", split}
        }}};
        boxblurFilter(src, dst, {step, src});
        REQUIRE(dst.data.size() == 1);
        REQUIRE(std::abs(dst.data[0].r - 0.25f) < 0.001f);
        REQUIRE(std::abs(dst.data[0].g - 0.5f) < 0.001f);
        REQUIRE(std::abs(dst.data[0].b - 1.0f) < 0.001f);
    }
}

TEST_CASE("LoG rejects constant signals and preserves signed edge responses", "[kernel]") {
    image<float> src(9, 9), dst;
    const json step = {{"filter", "lofg"}};
    for (auto& p : src.data) p = {0.25f, 0.5f, 1.f};
    laplacianOfGaussianFilter(src, dst, {step, src});
    for (const auto& p : dst.data) REQUIRE((p.r == 0 && p.g == 0 && p.b == 0));

    src.data[40].r += 0.5f;
    laplacianOfGaussianFilter(src, dst, {step, src});
    REQUIRE(dst.data[40].r == 8.f);
    REQUIRE(dst.data[39].r == -1.f);
}
