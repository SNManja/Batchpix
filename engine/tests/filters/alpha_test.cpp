#include "pipeline/pipeline.hpp"
#include "registry/filter_registry.hpp"
#include <catch2/catch_test_macros.hpp>
#include <cmath>

namespace {
image<float> filtered(image<float> img, const std::string& name, const json& params = json::object()) {
    const json step = {{"filter", name}, {"params", params}};
    Pipeline pipeline(json{{"pipeline", json::array({step})}});
    REQUIRE(pipeline.warnings().empty());
    pipeline.apply(img);
    return img;
}

image<float> cutout(int w, int h) {
    image<float> img(w, h);
    img.allocateAlpha();
    for (size_t i = 0; i < img.data.size(); ++i) {
        img.data[i] = {0, 0, 1};
        img.setAlpha(i, 0);
    }
    const int center = h / 2 * w + w / 2;
    img.data[center] = {1, 0, 0};
    img.setAlpha(center, 1);
    return img;
}
}

TEST_CASE("Flip maps RGB and opacity together on both axes", "[alpha]") {
    auto src = cutout(5, 3);
    src.setAlpha(1, .3f);
    src.data[1] = {.1f, .2f, .3f};
    for (const auto& dir : {"horizontal", "vertical"}) {
        const json params = {{"direction", dir}};
        const auto out = filtered(src, "mirror", params);
        const int target = std::string(dir) == "horizontal" ? 3 : 11;
        CHECK(out.alphaAt(target) == .3f);
        CHECK(out.data[target] == src.data[1]);
        CHECK(filtered(out, "mirror", params) == src);
    }
}

TEST_CASE("Stride takes coverage from the corresponding kernel center", "[alpha]") {
    auto src = cutout(11, 7);
    for (size_t i = 0; i < src.data.size(); ++i) src.setAlpha(i, i / 100.f);
    for (const auto& name : {"blur", "gaussianBlur", "motionblur", "emboss", "sharpen", "lofg", "sobel"}) {
        for (int stride : {2, 3}) {
            CAPTURE(name, stride);
            const auto out = filtered(src, name, {{"stride", stride}});
            REQUIRE(out.width == 10 / stride + 1);
            REQUIRE(out.height == 6 / stride + 1);
            REQUIRE(out.alpha().size() == out.data.size());
            for (int y = 0; y < out.height; ++y)
                for (int x = 0; x < out.width; ++x)
                    CHECK(out.alphaAt(y * out.width + x) == src.alphaAt((y * src.width + x) * stride));
        }
    }
}

TEST_CASE("Positive kernels ignore hidden blue and optionally soften coverage", "[alpha]") {
    const auto src = cutout(5, 5);
    for (const auto& name : {"blur", "gaussianBlur", "motionblur"}) {
        CAPTURE(name);
        const auto kept = filtered(src, name);
        CHECK(kept.alpha() == src.alpha());
        CHECK(kept.data[12].b == 0);
        CHECK(std::abs(kept.data[12].r - 1) < 1e-5f);
        const auto soft = filtered(src, name, {{"blurAlpha", true}});
        CHECK(soft.alphaAt(12) > 0);
        CHECK(soft.alphaAt(12) < 1);
        CHECK(soft.alphaAt(6) > 0);
        CHECK(soft.data[6].b == 0);
    }
}

TEST_CASE("Separate blur passes match the full kernel including partial coverage and borders", "[alpha]") {
    auto src = cutout(9, 7);
    for (size_t i = 0; i < src.data.size(); ++i) src.setAlpha(i, (i % 5) * .25f);
    for (const auto& border : {"clamp", "wrap", "constant", "mirror"}) {
        for (const auto& name : {"gaussianBlur", "blur"}) {
            for (bool blur : {false, true}) {
                CAPTURE(border, name, blur);
                json options = {{"size", 9}, {"stride", 2}, {"border", border}, {"blurAlpha", blur}};
                const auto split = filtered(src, name, options);
                options["splitKernelEnabled"] = false;
                const auto full = filtered(src, name, options);
                for (size_t i = 0; i < full.data.size(); ++i) {
                    CHECK(std::abs(split.alphaAt(i) - full.alphaAt(i)) < 1e-5f);
                    CHECK(std::abs(split.data[i].r - full.data[i].r) < 1e-5f);
                    CHECK(std::abs(split.data[i].b - full.data[i].b) < 1e-5f);
                }
            }
        }
    }
}

TEST_CASE("Pixelate and Median can change coverage independently of color", "[alpha]") {
    auto src = cutout(3, 3);
    src.setAlpha(0, .25f);
    const auto blocks = filtered(src, "pixelate", {{"size", 2}, {"pixelateAlpha", true}});
    CHECK(blocks.alphaAt(0) == .3125f);
    CHECK(blocks.alphaAt(8) == 0);
    CHECK(blocks.data[0].r == .8f);
    CHECK(filtered(src, "pixelate").alpha() == src.alpha());
    const auto median = filtered(src, "median");
    CHECK(median.alpha() == src.alpha());
    CHECK(median.data[4] == src.data[4]);
    CHECK(filtered(src, "median", {{"filterAlpha", true}}).alphaAt(4) == 0);
}

TEST_CASE("Sobel, Scharr and LoG detect silhouettes only on request", "[alpha]") {
    auto src = cutout(5, 5);
    src.setAlpha(13, 1.f);
    src.data[13] = src.data[12];
    for (const auto& name : {"sobel", "lofg"}) {
        for (bool scharr : {false, true}) {
            json options = json::object();
            if (std::string(name) == "sobel") options["scharr"] = scharr;
            CHECK(std::abs(filtered(src, name, options).data[12].r) < 1e-6f);
            options["includeAlphaEdges"] = true;
            const auto edges = filtered(src, name, options);
            CHECK(edges.alpha() == src.alpha());
            CHECK(edges.data[12].r > 0);
        }
    }
}

TEST_CASE("Glow and shifted channels extend without revealing hidden colors", "[alpha]") {
    auto src = cutout(9, 1);
    src.data[4] = {1, 1, 1};
    src.setAlpha(4, 0);
    src.data[5] = {1, 0, 0};
    src.setAlpha(5, 1);
    for (const auto& name : {"bloom", "chromaticAberration"}) {
        CAPTURE(name);
        json params = {{"amount", 2.f}};
        CHECK(filtered(src, name, params).alpha() == src.alpha());
        params["extendAlpha"] = true;
        const auto out = filtered(src, name, params);
        CHECK(out.alphaAt(6) > 0);
        CHECK(out.data[6].r > 0);
        CHECK(out.data[6].b == 0);
        CHECK(out.data[6].g == 0);
    }
}

TEST_CASE("Invisible colors do not leak through neighborhood operations", "[alpha]") {
    auto src = cutout(9, 7);
    for (size_t i = 0; i < src.data.size(); ++i) {
        if (i % 3 == 0) continue;
        src.setAlpha(i, i % 2 ? 1.f : .4f);
        src.data[i] = {.3f, .45f, .6f};
    }
    auto other = src;
    for (size_t i = 0; i < src.data.size(); ++i)
        if (!src.alphaAt(i)) other.data[i] = {.48f, .48f, .48f};
    for (const auto& name : {"atkinson", "floydSteinberg", "halftone", "sharpen", "unsharpMask",
                             "emboss", "median", "blur", "sobel", "lofg", "bloom", "chromaticAberration"}) {
        CAPTURE(name);
        const bool dither = std::string(name) == "atkinson" || std::string(name) == "floydSteinberg"
                         || std::string(name) == "halftone";
        json params = json::object();
        if (dither) params["dithering"] = {{"type",name}};
        const auto a = filtered(src, dither ? "posterize" : name, params);
        const auto b = filtered(other, dither ? "posterize" : name, params);
        CHECK(a.alpha() == src.alpha());
        for (size_t i = 0; i < a.data.size(); ++i)
            if (a.alphaAt(i)) CHECK(a.data[i] == b.data[i]);
    }
}

TEST_CASE("Every filter accepts a fully transparent image and keeps finite pixels", "[alpha]") {
    auto img = cutout(5, 5);
    img.setAlpha(12, 0);
    const auto registry = getFilterRegistry().toJson();
    for (const auto& [name, desc] : registry.items()) {
        CAPTURE(name);
        json options = json::object();
        for (auto key : {"blurAlpha", "filterAlpha", "pixelateAlpha", "includeAlphaEdges", "extendAlpha"}) {
            if (!desc.at("params").contains(key)) continue;
            CHECK(desc.at("params").at(key).at("defaultValue") == false);
            options[key] = true;
            const auto opaque = img.rgbCopy();
            CHECK(filtered(opaque, name, options) == filtered(opaque, name));
        }
        const auto out = filtered(img, name, options);
        CHECK(out.alpha() == img.alpha());
        for (const auto& p : out.data) {
            CHECK(std::isfinite(p.r));
            CHECK(std::isfinite(p.g));
            CHECK(std::isfinite(p.b));
        }
    }
}
