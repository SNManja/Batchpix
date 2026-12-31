#include "analysis/analysis.hpp"
#include "pipeline/pipeline.hpp"
#include <catch2/catch_test_macros.hpp>
#include <numeric>

TEST_CASE("Analysis preserves the eight 8-bit distributions in a single pass", "[analysis]") {
    const image<float> input(4, 1, {{1, 0, 0}, {0, 1, 0}, {0, 0, 1}, {0.5f, 0.5f, 0.5f}});
    analysis::Config config;
    config.histograms.set();
    const auto result = analysis::analyze(input, config);
    const auto& h = result.histograms;
    for (const auto& bins : h) {
        REQUIRE(std::accumulate(bins.begin(), bins.end(), std::uint64_t{}) == 4);
    }
    for (auto channel : {analysis::redChannel, analysis::greenChannel, analysis::blueChannel}) {
        CHECK(h[channel][0] == 2);
        CHECK(h[channel][255] == 1);
        CHECK(h[channel][127] == 1);
    }
    CHECK(h[analysis::alpha][255] == 4);
    CHECK(h[analysis::greyscale][54] == 1);
    CHECK(h[analysis::greyscale][182] == 1);
    CHECK(h[analysis::greyscale][18] == 1);
    CHECK(h[analysis::greyscale][127] == 1);
    CHECK(h[analysis::intensity][85] == 3);
    CHECK(h[analysis::intensity][127] == 1);
    CHECK(h[analysis::value][255] == 3);
    CHECK(h[analysis::value][127] == 1);
    CHECK(h[analysis::chroma][255] == 3);
    CHECK(h[analysis::chroma][0] == 1);
}

TEST_CASE("Statistics switches are validated before processing", "[analysis]") {
    auto doc = json::parse(R"({"pipeline":[],"output_extension":"png"})");
    CHECK_FALSE(Pipeline(doc).statistics().has_value());
    doc["statistics"] = json::object();
    CHECK(Pipeline(doc).statistics()->histograms.none());
    for (const auto& info : analysis::channels) {
        doc["statistics"]["histograms"] = {{info.name, true}};
        const Pipeline pipeline(doc);
        REQUIRE(pipeline.statistics()->histograms.count() == 1);
        const auto result = analysis::analyze(image<float>(1, 1), *pipeline.statistics());
        for (std::size_t i = 0; i < analysis::channelCount; ++i) {
            CHECK(result.histograms[i][i == analysis::alpha ? 255 : 0] == (std::string(info.name) == analysis::channels[i].name));
        }
    }
    for (const auto& bad : json::parse(R"([false,{"unknown":true},{"histograms":[]},
        {"histograms":{"missing":true}},{"histograms":{"greyscale":1}}])")) {
        doc["statistics"] = bad;
        CHECK_THROWS_AS(Pipeline{doc}, std::invalid_argument);
    }
}

TEST_CASE("Transparency modes change RGB weights but always measure raw opacity", "[analysis][alpha]") {
    image<float> img(3, 1, {{0, 1, 0}, {1, 0, 0}, {1, 0, 0}});
    img.allocateAlpha();
    img.setAlpha(0, 0);
    img.setAlpha(1, .5f);
    auto doc = json::parse(R"({"pipeline":[],"output_extension":"png","background_color":[0,0,1],
        "statistics":{"histograms":{"redChannel":true,"alpha":true},
        "descriptive":{"channels":["alpha","redChannel"]}}})");
    const auto analyze = [&] { return analysis::analyze(img, *Pipeline(doc).statistics()); };
    CHECK(analyze().histograms[analysis::redChannel][255] == 1.5);
    for (const auto mode : analysis::modeNames) {
        CAPTURE(mode);
        doc["statistics"]["alpha_mode"] = mode;
        const auto result = analyze();
        const auto& a = result.histograms[analysis::alpha];
        CHECK(a[0] == 1);
        CHECK(a[128] == 1);
        CHECK(a[255] == 1);
        CHECK(result.coverage == .5);
        CHECK(result.transparent == 1);
        CHECK(result.partial == 1);
        CHECK(result.opaque == 1);
        REQUIRE(result.descriptive[analysis::alpha]);
        CHECK(result.descriptive[analysis::alpha]->median == 128);
        const auto& red = result.histograms[analysis::redChannel];
        switch (result.computed.mode) {
        case analysis::AlphaMode::weighted: CHECK(red[255] == 1.5); CHECK(red[0] == 0); break;
        case analysis::AlphaMode::visible: CHECK(red[255] == 2); CHECK(red[0] == 0); break;
        case analysis::AlphaMode::raw: CHECK(red[255] == 2); CHECK(red[0] == 1); break;
        case analysis::AlphaMode::composite:
            CHECK(red[0] == 1);
            CHECK(red[127] == 1);
            CHECK(red[255] == 1);
            break;
        }
    }
    for (const auto& bad : json::parse(R"([null,false,"unknown",1,{},[]])")) {
        doc["statistics"]["alpha_mode"] = bad;
        CHECK_THROWS_AS(Pipeline{doc}, std::invalid_argument);
    }
}

TEST_CASE("Empty color distributions have no metrics while alpha remains defined", "[analysis][alpha]") {
    image<float> img(1, 1);
    img.allocateAlpha();
    img.setAlpha(0, 0);
    analysis::Config config;
    config.descriptive.set();
    for (const auto mode : {analysis::AlphaMode::weighted, analysis::AlphaMode::visible}) {
        config.mode = mode;
        const auto result = analysis::analyze(img, config);
        CHECK(result.coverage == 0);
        CHECK_FALSE(result.descriptive[analysis::greyscale]);
        REQUIRE(result.descriptive[analysis::alpha]);
        CHECK(result.descriptive[analysis::alpha]->mean == 0);
    }
}

TEST_CASE("Weighted percentiles handle subpixel totals, gaps and ties", "[analysis][alpha]") {
    image<float> img(2, 1, {{0, 0, 0}, {1, 1, 1}});
    img.allocateAlpha();
    img.setAlpha(0, .125f);
    img.setAlpha(1, .375f);
    analysis::Config config;
    config.descriptive.set(analysis::redChannel);
    config.percentiles = {0, 25, 100};
    const auto result = analysis::analyze(img, config);
    REQUIRE(result.descriptive[analysis::redChannel]);
    const auto& m = *result.descriptive[analysis::redChannel];
    CHECK(m.mean == 191.25);
    CHECK(m.median == 255);
    CHECK(m.percentiles.at(0) == 0);
    CHECK(m.percentiles.at(25) == 127.5);
    CHECK(m.percentiles.at(100) == 255);
}

TEST_CASE("An RGB blend still reads the original after a previous filter", "[analysis][alpha]") {
    image<float> img(1, 1, {{1, 0, .5f}});
    img.allocateAlpha();
    img.setAlpha(0, .4f);
    const auto original = img;
    Pipeline(json::parse(R"({"pipeline":[{"filter":"invert"},
        {"filter":"alphaBlending","params":{"alpha":[0,0,0]}}]})")).apply(img);
    CHECK(img == original);
}
