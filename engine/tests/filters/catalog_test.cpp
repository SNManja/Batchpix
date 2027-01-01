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
        json params = {{"quantization",{{"type","uniform"},{"params",{{"depth",4}}}}}, {"perceptual", perceptual}};
        const auto out = filtered(src, "posterize", params);
        params["dithering"] = {{"type","floydSteinberg"},{"params",{{"amount",0}}}};
        REQUIRE(out == filtered(src, "posterize", params));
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
    reject("posterize", "quantization", {{"type","uniform"},{"params",{{"depth",1}}}});
    reject("pixelate", "size", 0);
}

TEST_CASE("Presentation metadata survives cloning without changing parameter values", "[registry]") {
    using namespace parameters;
    REQUIRE(effectCenter.clone()->toJson().at("uiHint") == "point2D");
    REQUIRE_THROWS_AS(FilterParameter<RGB>("bad", shadows.defaultValue(), "", shadows.restriction(),
        {UIHint::Point2D}), std::invalid_argument);
    REQUIRE(FilterParameter<RGB>("rgb", shadows.defaultValue(), "", shadows.restriction()).toJson().at("uiHint") == "auto");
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

TEST_CASE("Pixelate followed by Palette Mapping maps full and partial blocks while respecting PNG coverage", "[filters][retro]") {
    image<float> src(5, 1, {{1,0,0}, {0,0,1}, {1,1,1}, {1,1,1}, {0,0,0}});
    src.allocateAlpha();
    src.setAlpha(1, 0);
    for (const auto& palette : {json::array({{0,0,0},{1,1,1}}), json::array({{0,0,0},{1,0,0},{1,1,1}})}) {
        CAPTURE(palette);
        auto render = [&](const image<float>& input, bool alpha = false) {
            auto blocks = filtered(input, "pixelate", {{"size",2}, {"pixelateAlpha",alpha}});
            return filtered(blocks, "paletteMapping", {{"palette",palette}});
        };
        auto out = render(src);
        CHECK(out.alpha() == src.alpha());
        CHECK(out.data[0] == out.data[1]);
        CHECK(out.data[2] != out.data[4]);
        auto changed = src;
        changed.data[1] = {1,1,1};
        CHECK(render(changed) == out);
        out = render(src, true);
        CHECK(out.alphaAt(0) == .5f);
        CHECK(out.alphaAt(4) == 1.f);
    }
    CHECK_THROWS_AS(filtered(src, "paletteMapping", {{"palette","missing"}}), std::invalid_argument);
}

TEST_CASE("Stepped Gradient Map has four levels and ordered dithering follows the block grid", "[filters][retro]") {
    image<float> ramp(256, 1);
    for (int i = 0; i < 256; ++i) ramp.data[i] = pixel<float>{1,1,1} * (i / 255.f);
    const auto out = filtered(ramp, "gradientMap", {{"interpolation",{{"type","nearest"}}}});
    int transitions = 0;
    for (int i = 1; i < 256; ++i) transitions += out.data[i] != out.data[i - 1];
    CHECK(transitions == 3);
    image<float> flat(10, 2);
    std::fill(flat.data.begin(), flat.data.end(), pixel<float>{.22f,.22f,.22f});
    const auto pattern = filtered(flat, "gradientMap", {{"interpolation",{{"type","nearest"},{"params",{{"dithering",{{"type","bayer"},{"params",{{"size",2}}}}}}}}}});
    CHECK(pattern.data[0] == pattern.data[1]);
    CHECK(pattern.data[0] != pattern.data[2]);
    CHECK(pattern.data[0] == pattern.data[8]);
}

TEST_CASE("Mapping keeps detail within dither cells and preserves coverage", "[filters][mapping]") {
    image<float> src(3, 1, {{0,0,0}, {1,1,1}, {.22f,.22f,.22f}});
    src.allocateAlpha();
    src.setAlpha(0, .25f);
    for (const std::string name : {"gradientMap", "paletteMapping"}) {
        json params;
        if (name == "gradientMap") params["interpolation"]["type"] = "nearest";
        auto& bayer = (name == "gradientMap" ? params["interpolation"]["params"] : params)["dithering"];
        bayer = {{"type","bayer"},{"params",{{"size",8},{"amount",.2}}}};
        auto out = filtered(src, name.c_str(), params);
        CHECK(out.data[0] != out.data[1]);
        CHECK(out.alpha() == src.alpha());
        bayer["params"]["size"] = 0;
        CHECK_THROWS_AS(filtered(src, name.c_str(), params), std::invalid_argument);
    }
    const json colors = {{"gradient",json::array({
        {{"position",0},{"color",{1,0,0}}}, {{"position",.33},{"color",{0,1,0}}},
        {{"position",.67},{"color",{0,0,1}}}, {{"position",1},{"color",{1,1,0}}}
    })}};
    auto smooth = filtered(src, "gradientMap", colors);
    CHECK(smooth.data[0] == pixel<float>(1,0,0));
    CHECK(smooth.data[1] == pixel<float>(1,1,0));
    CHECK(smooth.data[2].r == 0);
    CHECK(smooth.data[2].g > 0);
    CHECK(smooth.data[2].b > 0);
    CHECK_THROWS_AS(filtered(src, "gradientMap", {{"gradient",json::array()}}), std::invalid_argument);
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
    CHECK(filtered(src, "crt", {{"pitch", {{"value", 100}, {"unit", "percentMin"}}}}) == out);
    CHECK(filtered(src, "crt", {{"pitch", {{"value", 1}, {"unit", "percentMin"}}}}) ==
          filtered(src, "crt", {{"pitch", 2}}));
}

TEST_CASE("Movable stops clamp endpoints and interpolate by position", "[mapping]") {
    const json a = {{"position",.25},{"color",{1,0,0}}};
    const json b = {{"position",.75},{"color",{0,0,1}}};
    const json params = {{"gradient",json::array({a,b})}};
    const float grey = std::pow(.375f, 2.2f);
    image<float> src(3, 1, {{0,0,0},{grey,grey,grey},{1,1,1}});
    const auto out = filtered(src, "gradientMap", params);
    CHECK(out.data[0] == pixel<float>(1,0,0));
    CHECK(std::abs(out.data[1].r - .75f) < 1e-5f);
    CHECK(out.data[2] == pixel<float>(0,0,1));
    auto nearest = params;
    nearest["interpolation"] = {{"type","nearest"}};
    CHECK(filtered(src,"gradientMap",nearest).data[1] == out.data[0]);
    const auto one = filtered(src, "paletteMapping", {{"palette",json::array({{.2,.4,.6}})}});
    CHECK(one.data[0] == one.data[2]);
    CHECK(one.data[0] == pixel<float>(.2f,.4f,.6f));
}

TEST_CASE("Prepared gradients retain sub-bin transitions across images", "[mapping]") {
    json stops = json::array();
    for (int i = -5; i <= 5; ++i)
        stops.push_back({{"position", .5 + i*.00001}, {"color", {i == 0 ? 1 : 0,0,0}}});
    Pipeline pipeline({{"pipeline",json::array({{{"filter","gradientMap"},{"params",{{"gradient",stops}}}}})}});
    for (int i = 0; i < 2; ++i) {
        const float half = std::pow(.5f,2.2f);
        image<float> src(3,1,{{0,0,0},{half,half,half},{1,1,1}});
        pipeline.apply(src);
        CHECK(src.data[0].r == 0);
        CHECK(src.data[1].r > .99f);
        CHECK(src.data[2].r == 0);
    }
}

TEST_CASE("Custom posterization selects only declared values with every strategy", "[dithering]") {
    image<float> src(17,7);
    for (int i = 0; i < 119; ++i) src.data[i] = {i / 118.f, .14f, .8f};
    json params = {{"perceptual",false}};
    params["quantization"] = {{"type","custom"},{"params",{{"levels",{0,.25,1}}}}};
    const auto plain = filtered(src, "posterize", params);
    CHECK(plain.data[0].g == .25f);
    CHECK(plain.data[0].b == 1.f);
    for (const auto type : {"bayer","atkinson","floydSteinberg","halftone"}) {
        params["dithering"] = {{"type",type}};
        const auto out = filtered(src, "posterize", params);
        CHECK(out != plain);
        for (auto p : out.data) CHECK((p.r == 0 || p.r == .25f || p.r == 1));
        params["dithering"]["params"]["amount"] = 0;
        CHECK(filtered(src, "posterize", params) == plain);
    }
}

TEST_CASE("Diffusion uses gradient positions independently of stop colors", "[dithering]") {
    image<float> src(12,5, std::vector<pixel<float>>(60,{.15f,.15f,.15f}));
    json params;
    params["interpolation"]["type"] = "nearest";
    params["interpolation"]["params"]["dithering"]["type"] = "floydSteinberg";
    params["gradient"] = json::array({
        {{"position",0},{"color",{1,0,0}}}, {{"position",1},{"color",{0,0,1}}}
    });
    auto a = filtered(src, "gradientMap", params);
    std::swap(params["gradient"][0]["color"], params["gradient"][1]["color"]);
    auto b = filtered(src, "gradientMap", params);
    CHECK(a.data.front() != a.data[1]);
    for (size_t i = 0; i < a.data.size(); ++i) CHECK(a.data[i].r == b.data[i].b);
}

TEST_CASE("Threshold and Palette Mapping dither within the chosen output set", "[dithering]") {
    const pixel<float> black{0,0,0}, white{1,1,1};
    for (const std::string name : {"threshold", "paletteMapping"}) {
        const bool binary = name == "threshold";
        const float v = binary ? .43f : std::pow(.43f, 2.2f);
        image<float> src(13, 9, std::vector<pixel<float>>(117, {v,v,v}));
        json params;
        if (binary) params["outputRange"] = {{"minVal",1},{"maxVal",0}};
        else params["palette"] = json::array({{0,0,0},{1,1,1}});
        const auto plain = filtered(src, name.c_str(), params);
        for (const auto type : {"bayer", "floydSteinberg", "atkinson", "halftone"}) {
            CAPTURE(name, type);
            params["dithering"] = {{"type",type}};
            const auto out = filtered(src, name.c_str(), params);
            CHECK(out != plain);
            for (auto p : out.data) CHECK((p == black || p == white));
            params["dithering"]["params"]["amount"] = 0;
            CHECK(filtered(src, name.c_str(), params) == plain);
        }
    }
}

TEST_CASE("Halftone shapes rotate and choose only gradient stops", "[dithering]") {
    image<float> src(25, 25, std::vector<pixel<float>>(625, {.22f,.22f,.22f}));
    json params;
    params["gradient"] = json::array({
        {{"position",0},{"color",{0,0,1}}}, {{"position",1},{"color",{1,0,0}}}
    });
    params["interpolation"]["type"] = "nearest";
    const auto plain = filtered(src, "gradientMap", params);
    auto& screen = params["interpolation"]["params"]["dithering"];
    screen["type"] = "halftone";
    std::vector<image<float>> patterns;
    for (const std::string shape : {"circle","square","diamond","line"}) {
        CAPTURE(shape);
        screen["params"] = {{"shape",shape},{"angle",0},{"size",12}};
        auto out = filtered(src, "gradientMap", params);
        CHECK(out.data.front() == pixel<float>(0,0,1));
        if (shape == "line") CHECK(out.data[6] == pixel<float>(0,0,1));
        for (const auto& previous : patterns) CHECK(out != previous);
        for (auto p : out.data) CHECK((p == pixel<float>(0,0,1) || p == pixel<float>(1,0,0)));
        patterns.push_back(out);
        screen["params"]["amount"] = 0;
        CHECK(filtered(src, "gradientMap", params) == plain);
    }
    screen["params"] = {{"shape","line"},{"angle",90},{"size",12}};
    CHECK(filtered(src, "gradientMap", params).data[6] == pixel<float>(1,0,0));
}

TEST_CASE("Image lengths convert from all units and validate before processing", "[length]") {
    const Length scale(400, 300);
    for (auto unit : {LengthUnit::Pixels, LengthUnit::PercentWidth, LengthUnit::PercentHeight,
                      LengthUnit::PercentMin, LengthUnit::PercentMax, LengthUnit::PercentDiagonal}) {
        const LengthValue value{1.5, unit};
        const auto copy = json(value).get<LengthValue>();
        CHECK(copy.value == value.value);
        CHECK(copy.unit == unit);
        CHECK(scale.fromPixels(scale.toPixels(value), unit) == value.value);
    }
    CHECK(scale.toPixels({1, LengthUnit::PercentDiagonal}) == 5);
    CHECK(scale.toPixels({1, LengthUnit::PercentMin}) == 3);
    CHECK(scale.toPixels({1, LengthUnit::PercentMax}) == 4);
    const auto& rule = parameters::pixelateSize.restriction();
    CHECK(rule.resolve({1.5, LengthUnit::PercentMin}, scale) == 5);
    CHECK(rule.resolve({0.0001, LengthUnit::PercentWidth}, scale) == 1);
    CHECK(rule.resolve({1e300, LengthUnit::PercentMax}, scale) == 4096);
    CHECK(parameters::dotSize.restriction().resolve({0.1, LengthUnit::PercentMin}, scale) == 2);
    CHECK(parameters::dotSize.restriction().resolve({100, LengthUnit::PercentMin}, scale) == 256);
    CHECK(parameters::pixelateSize.validateJson({{"unit","px"},{"value",8}}).empty());
    for (const auto& bad : json::parse(R"([0,1.2,4097,"12%",null,{},{"unit":"percentMin","value":0},
        {"unit":"px","value":1.25},{"unit":"percentWidth","value":"2"},{"unit":"x","value":4},
        {"unit":"percentMin","value":1,"typo":true}])")) {
        CHECK_FALSE(parameters::pixelateSize.validateJson(bad).empty());
    }
}

TEST_CASE("One prepared pipeline resolves block and screen sizes per image and after stride", "[length]") {
    const json relative = {{"unit","percentMin"},{"value",25}};
    for (const std::string mode : {"pixelate", "bayer", "halftone"}) {
        CAPTURE(mode);
        const auto recipe = [&](const json& size) {
            json step = {{"filter","pixelate"},{"params",{{"size",size}}}};
            if (mode != "pixelate") {
                step = {{"filter","threshold"},{"params",{{"dithering",{
                    {"type",mode},{"params",{{"size",size}}}
                }}}}};
            }
            return json{{"pipeline", json::array({
                {{"filter","blur"},{"params",{{"size",1},{"stride",2}}}}, step
            })}};
        };
        const Pipeline reusable(recipe(relative));
        for (const int width : {15, 41}) {
            image<float> input(width, 31);
            for (int i = 0; i < width * 31; ++i) {
                const float v = float(i * 13 % 31) / 30;
                input.data[i] = {v,v,v};
            }
            auto expected = input;
            const int pixels = width == 15 ? 2 : 4;
            Pipeline(recipe(pixels)).apply(expected);
            reusable.apply(input);
            CHECK(input == expected);
        }
    }
}

TEST_CASE("Relative kernel widths, sampling and fractional offsets match explicit pixels", "[length]") {
    image<float> src(40, 20);
    for (int i = 0; i < 800; ++i) {
        const float v = float(i * 13 % 31) / 30;
        src.data[i] = {1 - v, v, v / 2};
    }
    const auto percent = [](double value) { return json{{"value",value},{"unit","percentMin"}}; };
    for (const auto* name : {"blur","gaussianBlur","median","motionblur","unsharpMask","bloom"}) {
        CAPTURE(name);
        // 4 px is equidistant from 3 and 5, so choose 5. Just below 4 chooses 3.
        CHECK(filtered(src, name, {{"size",percent(20)}}) == filtered(src, name, {{"size",5}}));
        CHECK(filtered(src, name, {{"size",percent(19)}}) == filtered(src, name, {{"size",3}}));
        CHECK_THROWS_AS(filtered(src, name, {{"size",4}}), std::invalid_argument);
    }
    for (const auto* name : {"gaussianBlur","unsharpMask","bloom"}) {
        CAPTURE(name);
        CHECK(filtered(src, name, {{"sigma",percent(6.25)}}) == filtered(src, name, {{"sigma",1.25}}));
        CHECK_THROWS_AS(filtered(src, name, {{"sigma",percent(0)}}), std::invalid_argument);
    }
    for (const auto* name : {"blur","gaussianBlur","motionblur","emboss","sharpen","lofg","sobel"}) {
        CAPTURE(name);
        const auto out = filtered(src, name, {{"stride",percent(10)}});
        CHECK(out.width == 20);
        CHECK(out.height == 10);
        CHECK(out == filtered(src, name, {{"stride",2}}));
    }
    for (const double amount : {-1.25, 0., 1.25})
        CHECK(filtered(src, "chromaticAberration", {{"amount",percent(amount * 5)}}) ==
              filtered(src, "chromaticAberration", {{"amount",amount}}));
    CHECK(filtered(src, "median", {{"size",percent(100)}}) == filtered(src, "median", {{"size",15}}));
}
