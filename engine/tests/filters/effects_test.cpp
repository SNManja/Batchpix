#include "pipeline/pipeline.hpp"
#include "validation/pipeline_validator.hpp"
#include <catch2/catch_test_macros.hpp>
#include <cmath>

namespace {
image<float> runEffect(image<float> src, const std::string& id, const json& params = json::object()) {
    const json step = {{"filter", id}, {"params", params}};
    Pipeline(json{{"pipeline", json::array({step})}}).apply(src);
    return src;
}
}

TEST_CASE("Motion preserves its legacy diagonal and averages along the selected axis", "[filters]") {
    image<float> impulse(9, 9);
    impulse.data[40] = {1, 1, 1};
    const auto legacy = runEffect(impulse, "motionblur");
    for (int i = 0; i < 81; ++i)
        REQUIRE(legacy.data[i].r == (i >= 20 && i <= 60 && i % 10 == 0 ? 0.2f : 0.f));
    for (int angle : {0, 30, 45, 90, 135, 160, 180}) {
        CAPTURE(angle);
        const auto result = runEffect(impulse, "motionblur", {{"size", 7}, {"angle", angle}});
        float total = 0;
        for (const auto p : result.data) total += p.r;
        REQUIRE(std::abs(total - 1.f) < 1e-5f);
        if (angle == 0) REQUIRE(result.data[39].r > 0);
        if (angle == 90) REQUIRE(result.data[31].r > 0);
    }
}

TEST_CASE("Median removes isolated specks and Gaussian effects isolate detail and light", "[filters]") {
    image<float> src(9, 9);
    src.data[40] = {1, 1, 1};
    REQUIRE(runEffect(src, "median") == image<float>(9, 9));
    REQUIRE(runEffect(src, "median", {{"size", 1}}) == src);
    REQUIRE(runEffect(src, "unsharpMask").data[40].r > 1.f);
    REQUIRE(runEffect(src, "unsharpMask", {{"threshold", 1}}) == src);
    const json bloomDefaults = {{"size", 41}, {"sigma", 7}, {"threshold", 0.25}, {"amount", 2}};
    REQUIRE(runEffect(src, "bloom") == runEffect(src, "bloom", bloomDefaults));
    REQUIRE(runEffect(src, "bloom").data[39].r > 0);
    REQUIRE(runEffect(src, "bloom", {{"threshold", 1}}) == src);
    const image<float> single(1, 1, {{1, 1, 1}});
    REQUIRE(runEffect(single, "median", {{"border", "mirror"}, {"size", 15}}) == single);
    REQUIRE(runEffect(single, "median", {{"border", "constant"}}).data[0].r == 0);
}

TEST_CASE("Sepia blends with the current step and Duotone maps both endpoints", "[filters]") {
    const image<float> ramp(3, 1, {{0,0,0}, {0.5f,0.5f,0.5f}, {1,1,1}});
    for (const auto* id : {"sepia", "duotone", "bloom", "unsharpMask", "filmGrain", "vignette", "chromaticAberration"})
        REQUIRE(runEffect(ramp, id, {{"amount", 0}}) == ramp);
    const auto full = runEffect(ramp, "sepia");
    const auto half = runEffect(ramp, "sepia", {{"amount", 0.5}});
    REQUIRE(half.data[1] == (ramp.data[1] + full.data[1]) * 0.5f);
    const auto mapped = runEffect(ramp, "duotone", {{"shadows", {1,0,0}}, {"highlights", {0,0,1}}});
    REQUIRE(mapped.data[0] == pixel<float>(1,0,0));
    REQUIRE(mapped.data[1] == pixel<float>(0.5f,0,0.5f));
    REQUIRE(mapped.data[2] == pixel<float>(0,0,1));
}

TEST_CASE("Radial effects keep their center and move channels independently", "[filters]") {
    image<float> src(5, 5);
    for (int i = 0; i < 25; ++i) src.data[i] = {i / 24.f, 1, i / 24.f};
    const json vignetteDefaults = {{"amount", 0.75}, {"radius", 0.25}, {"softness", 0.45}};
    REQUIRE(runEffect(src, "vignette") == runEffect(src, "vignette", vignetteDefaults));
    const auto dark = runEffect(src, "vignette", {{"center", {0,0}}, {"softness", 0}});
    REQUIRE(dark.data[0] == src.data[0]);
    REQUIRE(dark.data[24].g < 1.f);
    const auto shifted = runEffect(src, "chromaticAberration", {{"amount", 1}});
    REQUIRE(shifted.data[12] == src.data[12]);
    REQUIRE(shifted.data[13].r < src.data[13].r);
    REQUIRE(shifted.data[13].g == 1.f);
    REQUIRE(shifted.data[13].b > src.data[13].b);
}

TEST_CASE("Grain and Atkinson restart fixed seeds, halftone preserves black and white", "[filters]") {
    const image<float> grey(32, 32, std::vector<pixel<float>>(1024, {0.4f,0.4f,0.4f}));
    for (const std::string id : {"filmGrain", "posterize"}) {
        json params = {{"seed", 42}};
        auto& settings = id == "posterize" ? params["dithering"]["params"]["noiseSettings"] : params;
        if (id == "posterize") {
            params.erase("seed");
            params["dithering"]["type"] = "atkinson";
            settings = {{"seed",42},{"noise",.5}};
        }
        const auto a = runEffect(grey, id, params);
        REQUIRE(runEffect(grey, id, params) == a);
        settings["seed"] = 43;
        REQUIRE(runEffect(grey, id, params) != a);
    }
    const auto mono = runEffect(grey, "filmGrain", {{"seed", 4}});
    REQUIRE(mono.data[0].r == mono.data[0].g);
    for (float v : {0.f, 1.f}) {
        image<float> solid(8, 8, std::vector<pixel<float>>(64, {v,v,v}));
        REQUIRE(runEffect(solid, "threshold", {{"dithering", {{"type", "halftone"}}}}) == solid);
    }
    const json screen = {{"type", "halftone"}, {"params", {{"angle", 0}, {"size", 8}}}};
    const auto dots = runEffect(grey, "threshold", {{"dithering", screen}});
    REQUIRE(dots.data[0].r == 0);
    REQUIRE(dots.data[4 * 32 + 4].r == 1);
}

TEST_CASE("Atkinson diffuses one eighth to both following horizontal pixels", "[filters]") {
    const image<float> src(3, 1, {{0.4f,0,0}, {0.46f,0,0}, {0.52f,0,0}});
    const auto out = runEffect(src, "posterize", {{"dithering",{{"type","atkinson"}}}, {"perceptual", false}});
    REQUIRE(out.data[0].r == 0);
    REQUIRE(out.data[1].r == 1);
    REQUIRE(out.data[2].r == 1);
}

TEST_CASE("Invalid effect parameters fail before processing", "[registry][filters]") {
    PipelineValidator validator(getFilterRegistry());
    auto reject = [&](const char* id, const char* key, json value) {
        const json step = {{"filter",id},{"params",{{key,value}}}};
        REQUIRE_FALSE(validator.validatePipeline(json::array({step})).isValid());
    };
    reject("median", "size", 4);
    reject("unsharpMask", "sigma", 0);
    reject("bloom", "size", 257);
    reject("sepia", "amount", 1.1);
    reject("motionblur", "angle", 181);
    reject("threshold", "dithering", {{"type","halftone"},{"params",{{"size",1}}}});
    reject("threshold", "dithering", {{"type","halftone"},{"params",{{"shape","bad"}}}});
    reject("chromaticAberration", "center", {0,1,2});
    reject("vignette", "center", {-1,0});
    reject("filmGrain", "seed", -1);
    reject("duotone", "shadows", {1,0,2});
    reject("posterize", "dithering", {{"type","atkinson"},{"params",{{"amount",2}}}});
}
