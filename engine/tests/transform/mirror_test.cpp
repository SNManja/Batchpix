#include <catch2/catch_test_macros.hpp>
#include "filters/transform.hpp"
#include "validation/pipeline_validator.hpp"

TEST_CASE("Flip preserves center lines and defaults to left-right", "[mirror]") {
    const PipelineValidator validator(getFilterRegistry());
    for (const std::string direction : {"", "horizontal", "vertical", "diagonal"}) {
        json step = {{"filter", "mirror"}};
        if (!direction.empty()) step["params"]["direction"] = direction;
        REQUIRE(validator.validatePipeline(json::array({step})).isValid() == (direction != "diagonal"));
        if (direction == "diagonal") continue;

        for (int w : {1, 3, 4}) for (int h : {1, 3, 4}) {
            CAPTURE(direction, w, h);
            image<float> src(w, h), flipped, restored;
            for (int i = 0; i < w * h; ++i) src.data[i] = {(i + 1) / 16.f, 0.5f, 1.f};
            mirrorFilter(src, flipped, {step, src});
            REQUIRE(flipped.width == w);
            REQUIRE(flipped.height == h);
            mirrorFilter(flipped, restored, {step, src});
            for (int y = 0; y < h; ++y) for (int x = 0; x < w; ++x) {
                const int i = y * w + x;
                const int expected = direction == "vertical" ? (h - 1 - y) * w + x : y * w + (w - 1 - x);
                REQUIRE(flipped.data[i].r == src.data[expected].r);
                REQUIRE(restored.data[i].r == src.data[i].r);
            }
        }
    }
}
