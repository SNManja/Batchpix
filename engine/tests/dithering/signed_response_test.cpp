#include <catch2/catch_test_macros.hpp>
#include <cmath>
#include "pipeline/pipeline.hpp"

TEST_CASE("Signed gamma preserves negative channels and values above one", "[dithering]") {
    image<float> img(1, 1);
    img.data.front() = {-0.25f, 0.25f, 2.f};
    perceptualGamma(img);
    const auto encoded = img.data.front();
    REQUIRE(encoded.r == -encoded.g);
    REQUIRE(encoded.g > 0.25f);
    REQUIRE(encoded.b > 1.f);
    linearizeGamma(img);
    REQUIRE(std::abs(img.data.front().r + 0.25f) < 1e-6f);
    REQUIRE(std::abs(img.data.front().g - 0.25f) < 1e-6f);
    REQUIRE(std::abs(img.data.front().b - 2.f) < 1e-6f);
}

TEST_CASE("Perceptual dithering handles both polarities of LoG", "[dithering]") {
    for (const auto* filter : {"bayer", "floydSteinberg"}) {
        for (const std::string domain : {"raw", "clamp"}) {
            CAPTURE(filter, domain);
            image<float> img(9, 9);
            img.data[40] = {1, 1, 1};
            const json steps = json::array({
                {{"filter", "lofg"}},
                {{"filter", "posterize"}, {"params", {{"quantization",{{"type","uniform"},{"params",{{"domain",domain}}}}},
                    {"dithering",{{"type",filter}}}, {"perceptual", true}}}}
            });
            Pipeline(json{{"pipeline", steps}}).apply(img);
            for (const auto& p : img.data) {
                REQUIRE(std::isfinite(p.r + p.g + p.b));
                if (domain == "clamp") REQUIRE((p.r >= 0 && p.r <= 1));
            }
            if (domain == "raw") {
                REQUIRE(img.data[39].r < 0);
                REQUIRE(img.data[40].r > 1);
            }
        }
    }
}
