#include "registry/parameters.hpp"
#include "pipeline/pipeline.hpp"
#include <catch2/catch_test_macros.hpp>
#include <cmath>

namespace {
image<float> filtered(image<float> input, const char* name, const json& params = json::object()) {
    const json step = {{"filter", name}, {"params", params}};
    Pipeline(json{{"pipeline", json::array({step})}}).apply(input);
    return input;
}
}

TEST_CASE("Gaussian weights are symmetric, normalized and separable", "[filters]") {
    image<float> impulse(15, 15);
    impulse.data[112] = {1, 1, 1};
    const auto blur = filtered(impulse, "gaussianBlur", {{"size", 7}, {"sigma", 1}});
    float total = 0;
    for (const auto& p : blur.data) total += p.r;
    REQUIRE(std::abs(total - 1) < 1e-5f);
    REQUIRE(blur.data[111] == blur.data[113]);
    REQUIRE(blur.data[111] == blur.data[97]);
    REQUIRE(blur.data[112].r > blur.data[111].r);
    REQUIRE(filtered(impulse, "gaussianBlur", {{"size", 1}}) == impulse);
    for (const auto* border : {"constant", "mirror", "wrap", "clamp"}) {
        image<float> src(5, 3);
        src.data[0] = {1, 0, 0};
        json opts = {{"size", 13}, {"sigma", 1.5}, {"border", border},
                     {"stride", 2}, {"scale", 2}, {"offset", 0.1}};
        const auto split = filtered(src, "gaussianBlur", opts);
        opts["splitKernelEnabled"] = false;
        const auto full = filtered(src, "gaussianBlur", opts);
        REQUIRE(split.width == 3);
        REQUIRE(split.height == 2);
        for (size_t i = 0; i < full.data.size(); ++i)
            REQUIRE(std::abs(full.data[i].r - split.data[i].r) < 1e-5f);
    }
}

TEST_CASE("Tone controls have neutral defaults and predictable channel responses", "[filters]") {
    const image<float> src(1, 1, {{0.25f, 0.5f, 1.f}});
    for (const auto* filter : {"saturation", "gamma", "whiteBalance"})
        REQUIRE(filtered(src, filter) == src);
    REQUIRE(filtered(src, "saturation", {{"amount", 0}}) == filtered(src, "bnw"));
    REQUIRE(filtered(src, "saturation", {{"amount", 2}}).data[0].b > 1.f);
    const image<float> signedInput(1, 1, {{-0.25f, 0.25f, 1.f}});
    const auto gamma = filtered(signedInput, "gamma", {{"gamma", 2}});
    REQUIRE(gamma.data[0] == pixel<float>(-0.5f, 0.5f, 1.f));
    const auto warm = filtered(src, "whiteBalance", {{"temperature", 1}});
    REQUIRE(warm.data[0] == pixel<float>(0.5f, 0.5f, 0.5f));
    const auto tinted = filtered(src, "whiteBalance", {{"tint", 1}});
    REQUIRE(tinted.data[0].g == 0.25f);
    REQUIRE(tinted.data[0].r > src.data[0].r);
}

TEST_CASE("Posterize matches Floyd-Steinberg without diffusion", "[filters]") {
    image<float> src(17, 1);
    for (int i = 0; i < 17; ++i) src.data[i] = {i / 16.f, -0.1f, 1.2f};
    for (bool perceptual : {false, true}) {
        json params = {{"depth", 4}, {"perceptual", perceptual}};
        const auto out = filtered(src, "posterize", params);
        params["amount"] = 0;
        REQUIRE(out == filtered(src, "FSDithering", params));
    }
}

TEST_CASE("Pixelate averages partial blocks and preserves dimensions", "[filters]") {
    image<float> src(3, 3);
    for (int i = 0; i < 9; ++i) src.data[i] = {i / 8.f, 0, 1};
    REQUIRE(filtered(src, "pixelate", {{"size", 1}}) == src);
    const auto out = filtered(src, "pixelate", {{"size", 2}});
    REQUIRE(out.width == 3);
    REQUIRE(out.height == 3);
    const float expected[] = {2, 2, 3.5, 2, 2, 3.5, 6.5, 6.5, 8};
    for (int i = 0; i < 9; ++i)
        REQUIRE(out.data[i] == pixel<float>(expected[i] / 8.f, 0, 1));
    const auto large = filtered(src, "pixelate");
    for (const auto& p : large.data) REQUIRE(p == pixel<float>(0.5f, 0, 1));
}

TEST_CASE("Catalog filters reject invalid controls during pipeline construction", "[filters]") {
    auto reject = [&](const char* name, const char* key, json value) {
        const json step = {{"filter", name}, {"params", {{key, value}}}};
        REQUIRE_THROWS_AS(Pipeline(json{{"pipeline", json::array({step})}}), std::invalid_argument);
    };
    reject("gaussianBlur", "sigma", 0);
    reject("gaussianBlur", "size", 4);
    reject("saturation", "amount", -1);
    reject("gamma", "gamma", 0);
    reject("whiteBalance", "temperature", 2);
    reject("whiteBalance", "tint", -2);
    reject("posterize", "depth", 1);
    reject("pixelate", "size", 0);
}

TEST_CASE("Presentation metadata survives cloning without changing parameter values", "[registry]") {
    using namespace parameters;
    REQUIRE(effectCenter.clone()->toJson().at("uiHint") == "point2D");
    REQUIRE_THROWS_AS(FilterParameter<RGB>("bad", shadows.defaultValue(), "", shadows.restriction(),
        {UIHint::Point2D}), std::invalid_argument);
    REQUIRE(alpha.toJson().at("uiHint") == "auto");
    REQUIRE(shadows.clone()->toJson().at("pairWith") == "highlights");
    REQUIRE(highlights.toJson().at("uiHint") == "color");
    REQUIRE_FALSE(highlights.toJson().contains("pairWith"));
    for (const auto* seed : {&noiseSeed, &grainSeed}) {
        const auto descriptor = seed->clone()->toJson();
        REQUIRE(descriptor.at("uiHint") == "seed");
        REQUIRE(descriptor.at("defaultValue") == seed->defaultValue());
    }
    for (const auto* slider : {&temperature, &tint}) {
        const auto descriptor = slider->clone()->toJson();
        REQUIRE(descriptor.at("uiHint") == "gradientSlider");
        REQUIRE(descriptor.at("gradient").size() == 3);
    }
    const auto rule = temperature.restriction();
    REQUIRE_THROWS_AS(FilterParameter<float>("bad", 0, "", rule, {UIHint::Seed}), std::invalid_argument);
    REQUIRE_THROWS_AS(FilterParameter<float>("bad", 0, "", rule,
        {UIHint::GradientSlider, {"#000000", "red"}}), std::invalid_argument);
}

TEST_CASE("Retro Console maps full and partial blocks while respecting PNG coverage", "[filters][retro]") {
    image<float> src(5, 1, {{1,0,0}, {0,0,1}, {1,1,1}, {1,1,1}, {0,0,0}});
    src.allocateAlpha();
    src.setAlpha(1, 0);
    for (const auto palette : {"Pocket Green", "Pocket Silver", "Virtual Red", "Pocket Color", "Cartridge 8", "Arcade 16"}) {
        CAPTURE(palette);
        json params = {{"palette",palette}, {"size",2}, {"dither",0}};
        auto out = filtered(src, "retroConsole", params);
        CHECK(out.alpha() == src.alpha());
        CHECK(out.data[0] == out.data[1]);
        CHECK(out.data[2] != out.data[4]);
        auto changed = src;
        changed.data[1] = {1,1,1};
        CHECK(filtered(changed, "retroConsole", params) == out);
        params["pixelateAlpha"] = true;
        out = filtered(src, "retroConsole", params);
        CHECK(out.alphaAt(0) == .5f);
        CHECK(out.alphaAt(4) == 1.f);
    }
    CHECK_THROWS_AS(filtered(src, "retroConsole", {{"palette","missing"}}), std::invalid_argument);
}

TEST_CASE("Pocket Green has four levels and ordered dithering follows the block grid", "[filters][retro]") {
    image<float> ramp(256, 1);
    for (int i = 0; i < 256; ++i) ramp.data[i] = pixel<float>{1,1,1} * (i / 255.f);
    const auto out = filtered(ramp, "retroConsole", {{"size",1},{"dither",0}});
    int transitions = 0;
    for (int i = 1; i < 256; ++i) transitions += out.data[i] != out.data[i - 1];
    CHECK(transitions == 3);
    image<float> flat(10, 2);
    std::fill(flat.data.begin(), flat.data.end(), pixel<float>{.22f,.22f,.22f});
    const auto pattern = filtered(flat, "retroConsole", {{"size",2},{"dither",1}});
    CHECK(pattern.data[0] == pattern.data[1]);
    CHECK(pattern.data[0] != pattern.data[2]);
    CHECK(pattern.data[0] == pattern.data[8]);
}

TEST_CASE("CRT stripes and scanlines preserve opacity and can be disabled", "[filters][retro]") {
    image<float> src(4, 5);
    std::fill(src.data.begin(), src.data.end(), pixel<float>{1,1,1});
    src.allocateAlpha();
    src.setAlpha(0, .25f);
    CHECK(filtered(src, "crt", {{"scanlines",0},{"mask",0}}) == src);
    const auto out = filtered(src, "crt");
    CHECK(out.alpha() == src.alpha());
    CHECK(out.data[0].r > out.data[0].g);
    CHECK(out.data[1].g > out.data[1].b);
    CHECK(out.data[0] == out.data[3]);
    CHECK(out.data[0] == out.data[16]);
    CHECK(out.data[8].r < out.data[0].r);
}
