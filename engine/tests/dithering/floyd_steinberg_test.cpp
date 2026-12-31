#include <catch2/catch_test_macros.hpp>
#include "pipeline/pipeline.hpp"
#include "validation/pipeline_validator.hpp"

TEST_CASE("Floyd-Steinberg restarts fixed noise per image and ignores inactive noise", "[dithering]") {
    image<float> src(32, 32);
    for (int i = 0; i < 1024; ++i)
        src.data[i] = {float(i % 32) / 31, float(i / 32) / 31, 0.4f};

    auto pipeline = [](int seed, float noise, float amount) {
        const json step = {{"filter", "posterize"}, {"params", {
            {"dithering",{{"type","floydSteinberg"},{"params",{{"amount",amount},{"noiseSettings",{{"seed",seed},{"noise",noise}}}}}}}
        }}};
        return Pipeline(json{{"pipeline", json::array({step})}});
    };
    const auto fixed = pipeline(42, 0.1f, 1.f);
    auto first = src, other = src, repeated = src;
    fixed.apply(first);
    pipeline(43, 0.1f, 1.f).apply(other);
    fixed.apply(repeated);
    REQUIRE(first == repeated);
    REQUIRE(first != other);

    for (const float amount : {0.f, 1.f}) {
        auto a = src, b = src;
        pipeline(42, 0.f, amount).apply(a);
        pipeline(43, amount == 0.f ? 0.1f : 0.f, amount).apply(b);
        REQUIRE(a == b);
    }
}

TEST_CASE("Floyd-Steinberg accepts only nonnegative integer seeds", "[registry][dithering]") {
    const PipelineValidator validator(getFilterRegistry());
    for (const auto& seed : json::array({0, 42, -1, 1.5, "42", 4294967297ULL})) {
        const json step = {{"filter", "posterize"}, {"params", {{"dithering",{{"type","floydSteinberg"},{"params",{{"noiseSettings",{{"seed",seed}}}}}}}}}};
        REQUIRE(validator.validatePipeline(json::array({step})).isValid() == (seed == 0 || seed == 42));
    }
}
